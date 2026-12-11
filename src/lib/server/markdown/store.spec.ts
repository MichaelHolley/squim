import { beforeAll, describe, expect, it } from 'vitest';
import { createTestUser, emailOf } from '#lib/server/db/test-users.js';
import {
	addEditor,
	deleteArtifact,
	getArtifact,
	nextChange,
	removeEditor,
	setVisibility,
	type ArtifactRecord
} from '#lib/server/artifact/access.js';
import { listSummaries } from '#lib/server/artifact/view.js';
import { createDiagram } from '#lib/server/diagram/store.js';
import { sceneSchema } from '#lib/diagram/schema.js';
import {
	commitMarkdown,
	createMarkdown,
	getMarkdownRevision,
	listMarkdown,
	viewMarkdown,
	viewMarkdownRevision
} from './store.ts';

let alice: string;
let bob: string;

beforeAll(() => {
	alice = createTestUser('alice');
	bob = createTestUser('bob');
});

function create(owner: string, key: string, body: string): ArtifactRecord {
	const result = createMarkdown(owner, key, 'init', body);
	if (result.status === 'error') throw new Error(result.message);
	return result.artifact;
}

describe('createMarkdown', () => {
	it('is idempotent for the same key and body, but refuses to overwrite a different body', () => {
		const first = createMarkdown(alice, 'md-retry', 'init', '# One');
		const retry = createMarkdown(alice, 'md-retry', 'init', '# One');
		const clash = createMarkdown(alice, 'md-retry', 'init', '# Two');
		if (first.status === 'error') throw new Error(first.message);

		expect(first.status).toBe('saved');
		expect(retry).toMatchObject({ status: 'existing', artifact: { id: first.artifact.id } });
		expect(clash).toMatchObject({ status: 'error', code: 'KEY_EXISTS' });
		expect(viewMarkdown(first.artifact.id, alice)?.title).toBe('One');
	});

	it('lets a diagram and a document share a key', async () => {
		const scene = sceneSchema.parse({ title: 'D', nodes: [{ id: 'a', label: 'A' }] });
		const diagram = await createDiagram(alice, 'md-same-key', 'init', scene);
		const document = createMarkdown(alice, 'md-same-key', 'init', '# Doc');

		expect(diagram.status).toBe('saved');
		expect(document.status).toBe('saved');
		expect(
			listSummaries(alice)
				.filter((a) => a.key === 'md-same-key')
				.map((a) => a.kind)
				.sort()
		).toEqual(['diagram', 'markdown']);
	});

	it('titles a document by its first heading, or by its key without one', () => {
		const titled = create(alice, 'md-titled', 'Intro\n\n# The **real** title\n\n# Second');
		const untitled = create(alice, 'md-untitled', 'Just text');

		expect(viewMarkdown(titled.id, alice)?.title).toBe('The real title');
		expect(viewMarkdown(untitled.id, alice)?.title).toBe('md-untitled');
		expect(listMarkdown(alice, 'REAL TITLE').map((d) => d.artifact.id)).toEqual([titled.id]);
	});
});

describe('commitMarkdown', () => {
	it('appends a revision, keeps earlier ones and refuses a stale base', () => {
		const doc = create(alice, 'md-history', 'v1');

		const saved = commitMarkdown(doc, alice, 1, 'edit', 'v2');
		const stale = commitMarkdown(doc, alice, 1, 'edit', 'v3');
		const noop = commitMarkdown(doc, alice, 2, 'same', 'v2');

		expect(saved).toMatchObject({ status: 'saved', revision: { n: 2 } });
		expect(stale).toMatchObject({ status: 'error', code: 'REVISION_CONFLICT' });
		expect(noop).toMatchObject({ status: 'noop', revision: { n: 2 } });
		expect(getMarkdownRevision(doc)?.body).toBe('v2');
		expect(getMarkdownRevision(doc, 1)?.body).toBe('v1');
	});

	it('turns an edit after access ended or deletion into NOT_FOUND', () => {
		const shared = create(alice, 'md-revoked', 'v1');
		addEditor(shared.id, alice, emailOf(bob));
		removeEditor(shared.id, alice, bob);
		const deleted = create(alice, 'md-deleted', 'v1');
		deleteArtifact(deleted.id, alice);

		expect(commitMarkdown(shared, bob, 1, 'edit', 'v2')).toMatchObject({ code: 'NOT_FOUND' });
		expect(commitMarkdown(deleted, alice, 1, 'edit', 'v2')).toMatchObject({ code: 'NOT_FOUND' });
		expect(getMarkdownRevision(shared)?.n).toBe(1);
	});
});

describe('change events', () => {
	it("wake the document's page and the overviews of its owner and editors", async () => {
		const carol = createTestUser('carol');
		const created = nextChange({ userId: alice });
		const doc = create(alice, 'md-live', 'v1');
		await expect(created).resolves.toMatchObject({ id: doc.id });

		addEditor(doc.id, alice, emailOf(carol));
		const page = nextChange({ id: doc.id });
		const owner = nextChange({ userId: alice });
		const editor = nextChange({ userId: carol });
		commitMarkdown(doc, carol, 1, 'edit', 'v2');

		await expect(page).resolves.toMatchObject({ id: doc.id });
		await expect(owner).resolves.toMatchObject({ id: doc.id });
		await expect(editor).resolves.toMatchObject({ id: doc.id });
	});
});

describe('access', () => {
	const levels = ['view', 'history', 'edit', 'delete'] as const;
	const allowed = (id: string, userId: string | undefined) =>
		levels.filter((access) => getArtifact(id, userId, access));

	it('keeps a new document private to its owner', () => {
		const doc = create(alice, 'md-private', '# Secret');

		expect(allowed(doc.id, alice)).toEqual(levels);
		expect(allowed(doc.id, bob)).toEqual([]);
		expect(allowed(doc.id, undefined)).toEqual([]);
		expect(viewMarkdown(doc.id, bob)).toBeNull();
		expect(listMarkdown(bob).map((d) => d.artifact.id)).not.toContain(doc.id);
	});

	it('shows only the latest revision of a public document, without its history', () => {
		const doc = create(alice, 'md-public', '# V1');
		commitMarkdown(doc, alice, 1, 'drop the secret', '# V2');
		setVisibility(doc.id, alice, true);

		for (const viewer of [bob, undefined]) {
			const view = viewMarkdown(doc.id, viewer);
			expect(view).toMatchObject({ n: 2, title: 'V2', public: true, canEdit: false });
			expect(view).not.toHaveProperty('message');
		}
		expect(viewMarkdownRevision(doc.id, bob, 1)).toBeNull();
		expect(viewMarkdownRevision(doc.id, alice, 1)).toMatchObject({ title: 'V1', message: 'init' });
	});

	it('lets editors edit and see history, but not delete', () => {
		const doc = create(alice, 'md-shared', '# V1');
		addEditor(doc.id, alice, emailOf(bob));

		expect(allowed(doc.id, bob)).toEqual(['view', 'history', 'edit']);
		expect(commitMarkdown(doc, bob, 1, 'edit', '# V2')).toMatchObject({ status: 'saved' });
		expect(viewMarkdownRevision(doc.id, bob, 1)).toMatchObject({ title: 'V1' });
		expect(viewMarkdown(doc.id, bob)).toMatchObject({
			canDelete: false,
			owner: { id: alice },
			editors: [{ id: bob }]
		});
		expect(deleteArtifact(doc.id, bob)).toBeUndefined();
	});
});
