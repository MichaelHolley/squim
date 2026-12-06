import { getEventListeners } from 'node:events';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { diagramRevision } from '#lib/server/db/schema.js';
import { createTestUser, emailOf } from '#lib/server/db/test-users.js';
import {
	addEditor,
	deleteArtifact,
	getArtifact,
	nextChange,
	removeEditor,
	setVisibility,
	watchChanges,
	type ArtifactRecord
} from '#lib/server/artifact/access.js';
import {
	commitRevision,
	createDiagram,
	diagramSummaries,
	getSnapshot,
	listDiagrams,
	viewDiagram,
	viewRevision
} from './store.ts';

const scene = (title: string, nodeIds: string[] = ['a']) =>
	sceneSchema.parse({ title, nodes: nodeIds.map((id) => ({ id, label: id.toUpperCase() })) });

let alice: string;
let bob: string;

beforeAll(() => {
	alice = createTestUser('alice');
	bob = createTestUser('bob');
});

async function create(owner: string, key: string, title: string): Promise<ArtifactRecord> {
	const result = await createDiagram(owner, key, 'init', scene(title));
	if (result.status === 'error') throw new Error(result.message);
	return result.artifact;
}

describe('createDiagram', () => {
	it('is idempotent for the same key and scene, but refuses to overwrite a different scene', async () => {
		const first = await createDiagram(alice, 'create-retry', 'init', scene('One'));
		const retry = await createDiagram(alice, 'create-retry', 'init', scene('One'));
		const clash = await createDiagram(alice, 'create-retry', 'init', scene('Two'));
		if (first.status === 'error') throw new Error(first.message);

		expect(first.status).toBe('saved');
		expect(retry).toMatchObject({ status: 'existing', artifact: { id: first.artifact.id } });
		expect(clash).toMatchObject({ status: 'error', code: 'KEY_EXISTS' });
		expect(getSnapshot(getArtifact(first.artifact.id, alice, 'view'))?.title).toBe('One');
	});
});

describe('ownership', () => {
	it('lets two users use the same key for separate diagrams', async () => {
		const mine = await create(alice, 'shared-key', 'Alice');
		const theirs = await create(bob, 'shared-key', 'Bob');

		expect(mine.id).not.toBe(theirs.id);
		expect(getSnapshot(getArtifact(mine.id, alice, 'view'))?.title).toBe('Alice');
		expect(getSnapshot(getArtifact(theirs.id, bob, 'view'))?.title).toBe('Bob');
	});

	it("hides other users' diagrams from listing and lookup by id", async () => {
		const secret = await create(alice, 'secret', 'Secret');

		expect(listDiagrams(bob).map((d) => d.artifact.id)).not.toContain(secret.id);
		expect(getArtifact(secret.id, bob, 'view')).toBeUndefined();
		expect(getArtifact(secret.id, alice, 'view')?.key).toBe('secret');
	});
});

describe('visibility', () => {
	const levels = ['view', 'history', 'edit', 'delete'] as const;
	const allowed = (id: string, userId: string | undefined) =>
		levels.filter((access) => getArtifact(id, userId, access));

	it('makes a new diagram private: only its owner can reach it at any level', async () => {
		const fresh = await create(alice, 'fresh-private', 'Fresh');

		expect(allowed(fresh.id, alice)).toEqual(levels);
		expect(allowed(fresh.id, bob)).toEqual([]);
		expect(allowed(fresh.id, undefined)).toEqual([]);
		expect(viewDiagram(fresh.id, bob)).toBeNull();
	});

	it('lets anyone view only the latest revision of a public diagram', async () => {
		const shown = await create(alice, 'shown', 'V1');
		await commitRevision(shown, alice, 1, 'edit', scene('V2'));
		setVisibility(shown.id, alice, true);

		expect(allowed(shown.id, alice)).toEqual(levels);
		expect(allowed(shown.id, bob)).toEqual(['view']);
		expect(allowed(shown.id, undefined)).toEqual(['view']);
		expect(viewDiagram(shown.id, undefined)).toMatchObject({ n: 2, public: true, canEdit: false });
		expect(viewDiagram(shown.id, alice)).toMatchObject({ n: 2, canEdit: true });
	});

	it('shows earlier revisions with their message only to the owner, even when public', async () => {
		const shown = await create(alice, 'shown-history', 'V1');
		await commitRevision(shown, alice, 1, 'rename', scene('V2'));
		setVisibility(shown.id, alice, true);

		expect(viewRevision(shown.id, alice, 1)).toMatchObject({ n: 1, title: 'V1', message: 'init' });
		expect(viewRevision(shown.id, bob, 1)).toBeNull();
		expect(viewRevision(shown.id, alice, 3)).toBeNull();
	});

	it('keeps the latest message and time from viewers of a public diagram, since they describe history', async () => {
		const shown = await create(alice, 'shown-message', 'V1');
		await commitRevision(shown, alice, 1, 'drop the prod hostname', scene('V2'));
		setVisibility(shown.id, alice, true);

		expect(viewDiagram(shown.id, alice)).toMatchObject({ n: 2, message: 'drop the prod hostname' });
		for (const viewer of [bob, undefined]) {
			const view = viewDiagram(shown.id, viewer);
			expect(view).toMatchObject({ n: 2 });
			expect(view).not.toHaveProperty('message');
			expect(view).not.toHaveProperty('at');
		}
	});

	it('keeps a public diagram out of other users’ listings', async () => {
		const shown = await create(alice, 'shown-unlisted', 'Shown');
		setVisibility(shown.id, alice, true);

		expect(listDiagrams(bob).map((d) => d.artifact.id)).not.toContain(shown.id);
	});

	it("refuses other users' attempts to delete or change the visibility of a public diagram", async () => {
		const shown = await create(alice, 'shown-guarded', 'Shown');
		setVisibility(shown.id, alice, true);

		expect(setVisibility(shown.id, bob, false)).toBeUndefined();
		expect(deleteArtifact(shown.id, bob)).toBeUndefined();
		expect(getArtifact(shown.id, alice, 'view')?.public).toBe(true);
	});

	it('hides a diagram again once its owner makes it private, and notifies watchers', async () => {
		const shown = await create(alice, 'shown-then-hidden', 'Shown');
		setVisibility(shown.id, alice, true);
		const change = nextChange({ id: shown.id });

		expect(setVisibility(shown.id, alice, false)?.public).toBe(false);
		await expect(change).resolves.toMatchObject({ id: shown.id });
		expect(allowed(shown.id, bob)).toEqual([]);
	});
});

describe('sharing', () => {
	const levels = ['view', 'history', 'edit', 'delete'] as const;
	const allowed = (id: string, userId: string | undefined) =>
		levels.filter((access) => getArtifact(id, userId, access));
	const editorIds = (id: string, userId: string) => {
		const view = viewDiagram(id, userId);
		return view?.canEdit ? view.editors.map((e) => e.id) : null;
	};

	it('gives an editor everything but deletion, and nobody else anything', async () => {
		const carol = createTestUser('carol');
		const shared = await create(alice, 'shared-access', 'V1');
		await commitRevision(shared, alice, 1, 'edit', scene('V2'));

		expect(addEditor(shared.id, alice, emailOf(bob))).toBe('ok');

		expect(allowed(shared.id, bob)).toEqual(['view', 'history', 'edit']);
		expect(allowed(shared.id, carol)).toEqual([]);
		expect(allowed(shared.id, undefined)).toEqual([]);
		expect(viewRevision(shared.id, bob, 1)).toMatchObject({ title: 'V1' });
		expect(viewDiagram(shared.id, bob)).toMatchObject({
			canEdit: true,
			canDelete: false,
			owner: { id: alice, name: 'alice' },
			editors: [{ id: bob, name: 'bob' }]
		});
		expect(viewDiagram(shared.id, alice)).toMatchObject({ canDelete: true });
		expect(deleteArtifact(shared.id, bob)).toBeUndefined();
		expect(setVisibility(shared.id, bob, true)?.public).toBe(true);
	});

	it('finds the account by email, ignoring case, and refuses non-editors and unknown emails', async () => {
		const carol = createTestUser('carol');
		const shared = await create(alice, 'shared-email', 'S');

		expect(addEditor(shared.id, alice, 'nobody@squim.test')).toBe('NO_ACCOUNT');
		expect(addEditor(shared.id, carol, emailOf(bob))).toBe('NOT_FOUND');
		expect(addEditor(shared.id, alice, emailOf(bob).toUpperCase())).toBe('ok');
		expect(editorIds(shared.id, alice)).toEqual([bob]);
	});

	it('ignores adding the owner or an existing editor, and never removes the owner', async () => {
		const shared = await create(alice, 'shared-owner', 'S');
		addEditor(shared.id, alice, emailOf(bob));

		expect(addEditor(shared.id, bob, emailOf(alice))).toBe('ok');
		expect(addEditor(shared.id, bob, emailOf(bob))).toBe('ok');
		expect(removeEditor(shared.id, bob, alice)).toBe(true);

		expect(editorIds(shared.id, alice)).toEqual([bob]);
		expect(allowed(shared.id, alice)).toEqual(levels);
	});

	it('lets editors add and remove editors, ending access at once', async () => {
		const carol = createTestUser('carol');
		const shared = await create(alice, 'shared-manage', 'S');
		addEditor(shared.id, alice, emailOf(bob));

		expect(addEditor(shared.id, bob, emailOf(carol))).toBe('ok');
		expect(removeEditor(shared.id, carol, bob)).toBe(true);

		expect(allowed(shared.id, bob)).toEqual([]);
		expect(removeEditor(shared.id, bob, carol)).toBe(false);
		expect(editorIds(shared.id, alice)).toEqual([carol]);
	});

	it("lists shared diagrams with their owner's name beside an own diagram with the same key", async () => {
		const shared = await create(alice, 'same-key', 'Alice');
		addEditor(shared.id, alice, emailOf(bob));
		const own = await create(bob, 'same-key', 'Bob');

		const summaries = diagramSummaries(bob).filter((d) => d.key === 'same-key');

		expect(summaries.map((d) => [d.id, d.sharedBy]).sort()).toEqual(
			[
				[shared.id, 'alice'],
				[own.id, null]
			].sort()
		);
	});

	it('wakes the overviews of editors when access is granted, a diagram changes, or access ends', async () => {
		const carol = createTestUser('carol');
		const shared = await create(alice, 'shared-live', 'L1');

		const granted = nextChange({ userId: carol });
		addEditor(shared.id, alice, emailOf(carol));
		await expect(granted).resolves.toMatchObject({ id: shared.id });

		const changed = nextChange({ userId: carol });
		await commitRevision(shared, alice, 1, 'edit', scene('L2'));
		await expect(changed).resolves.toMatchObject({ id: shared.id });

		const removed = nextChange({ userId: carol });
		const page = nextChange({ id: shared.id });
		removeEditor(shared.id, alice, carol);
		await expect(removed).resolves.toMatchObject({ id: shared.id });
		await expect(page).resolves.toMatchObject({ id: shared.id });
		expect(viewDiagram(shared.id, carol)).toBeNull();
	});

	it('turns an edit still in layout when access ends into NOT_FOUND', async () => {
		const shared = await create(alice, 'shared-revoked-mid-edit', 'V1');
		addEditor(shared.id, alice, emailOf(bob));

		const edit = commitRevision(shared, bob, 1, 'edit', scene('V2'));
		removeEditor(shared.id, alice, bob);

		await expect(edit).resolves.toMatchObject({ status: 'error', code: 'NOT_FOUND' });
		expect(getSnapshot(shared)?.n).toBe(1);
	});
});

describe('commitRevision', () => {
	it('appends a revision and keeps earlier ones readable', async () => {
		const history = await create(alice, 'history', 'V1');
		const result = await commitRevision(history, alice, 1, 'rename', scene('V2'));

		expect(result).toMatchObject({ status: 'saved', revision: { n: 2 } });
		expect(getSnapshot(history)?.title).toBe('V2');
		expect(getSnapshot(history, 1)?.title).toBe('V1');
	});

	it('lists each diagram once, at its latest revision', async () => {
		const listed = await create(alice, 'listed', 'V1');
		await commitRevision(listed, alice, 1, 'rename', scene('V2'));

		const rows = listDiagrams(alice).filter((d) => d.artifact.id === listed.id);

		expect(rows.map((d) => [d.latest.n, d.latest.scene.title])).toEqual([[2, 'V2']]);
	});

	it('does not create a revision when the scene is unchanged', async () => {
		const noop = await create(alice, 'noop', 'Same');
		const result = await commitRevision(noop, alice, 1, 'nothing', scene('Same'));

		expect(result).toMatchObject({ status: 'noop', revision: { n: 1 } });
	});

	it('lets only one of two concurrent edits on the same base revision land', async () => {
		const race = await create(alice, 'race', 'Base');

		const results = await Promise.all([
			commitRevision(race, alice, 1, 'left', scene('Left', ['a', 'b'])),
			commitRevision(race, alice, 1, 'right', scene('Right', ['a', 'c']))
		]);

		expect(results.map((r) => r.status).sort()).toEqual(['error', 'saved']);
		expect(results.find((r) => r.status === 'error')).toMatchObject({ code: 'REVISION_CONFLICT' });
		expect(getSnapshot(race)?.n).toBe(2);
	});
});

describe('deleteArtifact', () => {
	const revisionsOf = (id: string) =>
		db.select().from(diagramRevision).where(eq(diagramRevision.artifactId, id)).all();

	it('removes the diagram and all its revisions for its owner, and notifies watchers', async () => {
		const doomed = await create(alice, 'doomed', 'V1');
		await commitRevision(doomed, alice, 1, 'edit', scene('V2'));
		const ownerChange = nextChange({ userId: alice });
		const diagramChange = nextChange({ id: doomed.id });

		expect(deleteArtifact(doomed.id, alice)?.id).toBe(doomed.id);
		expect(getArtifact(doomed.id, alice, 'view')).toBeUndefined();
		expect(revisionsOf(doomed.id)).toEqual([]);
		await expect(ownerChange).resolves.toMatchObject({ id: doomed.id });
		await expect(diagramChange).resolves.toMatchObject({ id: doomed.id });
	});

	it("refuses to delete another user's diagram, which survives intact", async () => {
		const kept = await create(alice, 'kept', 'Kept');

		expect(deleteArtifact(kept.id, bob)).toBeUndefined();
		expect(getSnapshot(getArtifact(kept.id, alice, 'view'))?.title).toBe('Kept');
		expect(revisionsOf(kept.id)).toHaveLength(1);
	});

	it('turns an edit still in layout when the diagram is deleted into NOT_FOUND', async () => {
		const doomed = await create(alice, 'deleted-mid-edit', 'V1');

		const edit = commitRevision(doomed, alice, 1, 'edit', scene('V2'));
		deleteArtifact(doomed.id, alice);

		await expect(edit).resolves.toMatchObject({ status: 'error', code: 'NOT_FOUND' });
		expect(revisionsOf(doomed.id)).toEqual([]);
	});
});

describe('nextChange', () => {
	it('resolves only for a new revision of the watched diagram or owner', async () => {
		const watched = await create(alice, 'watched', 'W1');
		const other = await create(alice, 'other', 'O1');
		const elsewhere = await create(bob, 'elsewhere', 'E1');

		const watchedChange = nextChange({ id: watched.id });
		const aliceChange = nextChange({ userId: alice });

		await commitRevision(elsewhere, bob, 1, 'edit', scene('E2'));
		await commitRevision(other, alice, 1, 'edit', scene('O2'));
		await expect(aliceChange).resolves.toMatchObject({ id: other.id });

		await commitRevision(watched, alice, 1, 'edit', scene('W2'));
		await expect(watchedChange).resolves.toMatchObject({ id: watched.id });
	});

	it('resolves without a change when the watcher disconnects', async () => {
		const controller = new AbortController();
		const change = nextChange({ userId: alice }, controller.signal);

		controller.abort(new Error('closed'));

		await expect(change).resolves.toBeUndefined();
	});
});

describe('watchChanges', () => {
	const changeListeners = () =>
		getEventListeners((globalThis as { __squimEvents?: EventTarget }).__squimEvents!, 'change')
			.length;

	it('delivers a change made while the consumer holds the previous value', async () => {
		const watched = await create(alice, 'watched-live', 'L1');
		const watch = watchChanges(
			{ id: watched.id },
			new AbortController().signal,
			() => getSnapshot(getArtifact(watched.id, alice, 'view'))?.title
		);

		await expect(watch.next()).resolves.toEqual({ value: 'L1', done: false });
		await commitRevision(watched, alice, 1, 'edit', scene('L2'));
		await expect(watch.next()).resolves.toEqual({ value: 'L2', done: false });
		await watch.return();
	});

	it('stops listening when closed at a yield', async () => {
		const before = changeListeners();
		const watch = watchChanges({ userId: alice }, new AbortController().signal, () => null);

		await watch.next();
		expect(changeListeners()).toBe(before + 1);
		await watch.return();

		expect(changeListeners()).toBe(before);
	});
});
