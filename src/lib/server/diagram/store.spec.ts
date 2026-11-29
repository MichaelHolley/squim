import { getEventListeners } from 'node:events';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { revision, user } from '#lib/server/db/schema.js';
import { createTestUser } from '#lib/server/db/test-users.js';
import {
	addEditor,
	commitRevision,
	createDiagram,
	deleteDiagram,
	getDiagram,
	getSnapshot,
	listDiagrams,
	nextChange,
	removeEditor,
	setVisibility,
	viewDiagram,
	watchChanges,
	type DiagramRecord
} from './store.ts';

const scene = (title: string, nodeIds: string[] = ['a']) =>
	sceneSchema.parse({ title, nodes: nodeIds.map((id) => ({ id, label: id.toUpperCase() })) });

let alice: string;
let bob: string;
let carol: string;

beforeAll(() => {
	alice = createTestUser('alice');
	bob = createTestUser('bob');
	carol = createTestUser('carol');
});

const emailOf = (userId: string) =>
	db.select({ email: user.email }).from(user).where(eq(user.id, userId)).get()!.email;

async function create(owner: string, key: string, title: string): Promise<DiagramRecord> {
	const result = await createDiagram(owner, key, 'init', scene(title));
	if (result.status === 'error') throw new Error(result.message);
	return result.diagram;
}

describe('createDiagram', () => {
	it('is idempotent for the same key and scene, but refuses to overwrite a different scene', async () => {
		const first = await createDiagram(alice, 'create-retry', 'init', scene('One'));
		const retry = await createDiagram(alice, 'create-retry', 'init', scene('One'));
		const clash = await createDiagram(alice, 'create-retry', 'init', scene('Two'));
		if (first.status === 'error') throw new Error(first.message);

		expect(first.status).toBe('saved');
		expect(retry).toMatchObject({ status: 'existing', diagram: { id: first.diagram.id } });
		expect(clash).toMatchObject({ status: 'error', code: 'KEY_EXISTS' });
		expect(getSnapshot(getDiagram(first.diagram.id, alice, 'view'))?.title).toBe('One');
	});
});

describe('ownership', () => {
	it('lets two users use the same key for separate diagrams', async () => {
		const mine = await create(alice, 'shared-key', 'Alice');
		const theirs = await create(bob, 'shared-key', 'Bob');

		expect(mine.id).not.toBe(theirs.id);
		expect(getSnapshot(getDiagram(mine.id, alice, 'view'))?.title).toBe('Alice');
		expect(getSnapshot(getDiagram(theirs.id, bob, 'view'))?.title).toBe('Bob');
	});

	it("hides other users' diagrams from listing and lookup by id", async () => {
		const secret = await create(alice, 'secret', 'Secret');

		expect(listDiagrams(bob).map((d) => d.diagram.id)).not.toContain(secret.id);
		expect(getDiagram(secret.id, bob, 'view')).toBeUndefined();
		expect(getDiagram(secret.id, alice, 'view')?.key).toBe('secret');
	});
});

describe('visibility', () => {
	const levels = ['view', 'history', 'edit', 'delete'] as const;
	const allowed = (id: string, userId: string | undefined) =>
		levels.filter((access) => getDiagram(id, userId, access));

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

	it('keeps a public diagram out of other users’ listings', async () => {
		const shown = await create(alice, 'shown-unlisted', 'Shown');
		setVisibility(shown.id, alice, true);

		expect(listDiagrams(bob).map((d) => d.diagram.id)).not.toContain(shown.id);
	});

	it("refuses other users' attempts to delete or change the visibility of a public diagram", async () => {
		const shown = await create(alice, 'shown-guarded', 'Shown');
		setVisibility(shown.id, alice, true);

		expect(setVisibility(shown.id, bob, false)).toBeUndefined();
		expect(deleteDiagram(shown.id, bob)).toBeUndefined();
		expect(getDiagram(shown.id, alice, 'view')?.public).toBe(true);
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
		levels.filter((access) => getDiagram(id, userId, access));

	async function shared(key: string) {
		const target = await create(alice, key, 'Shared');
		expect(addEditor(target.id, alice, emailOf(bob).toUpperCase())).toBeNull();
		return target;
	}

	it('gives an editor every right but deletion, and nothing to anyone else', async () => {
		const target = await shared('share-rights');

		expect(allowed(target.id, bob)).toEqual(['view', 'history', 'edit']);
		expect(allowed(target.id, carol)).toEqual([]);
		expect(deleteDiagram(target.id, bob)).toBeUndefined();
		expect(setVisibility(target.id, bob, true)?.public).toBe(true);
		expect(viewDiagram(target.id, bob)).toMatchObject({ canEdit: true, canDelete: false });
		expect(viewDiagram(target.id, carol)?.members).toEqual([]);
	});

	it('lists shared diagrams with their owner, while the editor keeps their own key', async () => {
		const target = await shared('share-key');
		const own = await create(bob, 'share-key', 'Bob’s');

		const listing = listDiagrams(bob).filter((d) => d.diagram.key === 'share-key');

		expect(own.id).not.toBe(target.id);
		expect(listing.map((d) => [d.diagram.id, d.sharedBy])).toEqual(
			expect.arrayContaining([
				[target.id, 'alice'],
				[own.id, null]
			])
		);
	});

	it('lets editors add and remove editors, but never the owner', async () => {
		const target = await shared('share-manage');

		expect(addEditor(target.id, bob, emailOf(carol))).toBeNull();
		expect(addEditor(target.id, bob, emailOf(alice))).toMatchObject({ code: 'OWNER' });
		expect(addEditor(target.id, bob, 'nobody@squim.test')).toMatchObject({ code: 'NO_ACCOUNT' });
		removeEditor(target.id, carol, alice);
		removeEditor(target.id, carol, bob);

		expect(viewDiagram(target.id, carol)?.members.map((m) => [m.id, m.role])).toEqual([
			[alice, 'owner'],
			[carol, 'editor']
		]);
		expect(allowed(target.id, alice)).toEqual(levels);
		expect(allowed(target.id, bob)).toEqual([]);
	});

	it('refuses to share or unshare for users without edit access', async () => {
		const target = await shared('share-outsider');

		expect(addEditor(target.id, carol, emailOf(carol))).toMatchObject({ code: 'NOT_FOUND' });
		expect(removeEditor(target.id, carol, bob)).toBeUndefined();
		expect(allowed(target.id, bob)).toEqual(['view', 'history', 'edit']);
	});

	it("notifies an editor's overview when access is granted and removed", async () => {
		const target = await create(alice, 'share-live', 'Live');

		const granted = nextChange({ userId: bob });
		addEditor(target.id, alice, emailOf(bob));
		await expect(granted).resolves.toMatchObject({ id: target.id });

		const removed = nextChange({ userId: bob });
		removeEditor(target.id, alice, bob);
		await expect(removed).resolves.toMatchObject({ id: target.id });
		expect(listDiagrams(bob).map((d) => d.diagram.id)).not.toContain(target.id);
	});

	it('saves nothing from an edit still in layout when its editor is removed', async () => {
		const target = await shared('share-removed-mid-edit');

		const edit = commitRevision(target, bob, 1, 'edit', scene('V2'));
		removeEditor(target.id, alice, bob);

		await expect(edit).resolves.toMatchObject({ status: 'error', code: 'NOT_FOUND' });
		expect(getSnapshot(target)?.n).toBe(1);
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

		const rows = listDiagrams(alice).filter((d) => d.diagram.id === listed.id);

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

describe('deleteDiagram', () => {
	const revisionsOf = (id: string) =>
		db.select().from(revision).where(eq(revision.diagramId, id)).all();

	it('removes the diagram and all its revisions for its owner, and notifies watchers', async () => {
		const doomed = await create(alice, 'doomed', 'V1');
		await commitRevision(doomed, alice, 1, 'edit', scene('V2'));
		const ownerChange = nextChange({ userId: alice });
		const diagramChange = nextChange({ id: doomed.id });

		expect(deleteDiagram(doomed.id, alice)?.id).toBe(doomed.id);
		expect(getDiagram(doomed.id, alice, 'view')).toBeUndefined();
		expect(revisionsOf(doomed.id)).toEqual([]);
		await expect(ownerChange).resolves.toMatchObject({ id: doomed.id });
		await expect(diagramChange).resolves.toMatchObject({ id: doomed.id });
	});

	it("refuses to delete another user's diagram, which survives intact", async () => {
		const kept = await create(alice, 'kept', 'Kept');

		expect(deleteDiagram(kept.id, bob)).toBeUndefined();
		expect(getSnapshot(getDiagram(kept.id, alice, 'view'))?.title).toBe('Kept');
		expect(revisionsOf(kept.id)).toHaveLength(1);
	});

	it('turns an edit still in layout when the diagram is deleted into NOT_FOUND', async () => {
		const doomed = await create(alice, 'deleted-mid-edit', 'V1');

		const edit = commitRevision(doomed, alice, 1, 'edit', scene('V2'));
		deleteDiagram(doomed.id, alice);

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
			() => getSnapshot(getDiagram(watched.id, alice, 'view'))?.title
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
