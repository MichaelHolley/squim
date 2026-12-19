import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestUser, emailOf } from '#lib/server/db/test-users.js';
import { addEditor, removeEditor, setVisibility } from '#lib/server/artifact/access.js';
import { createMcpServer } from './mcp.ts';

async function connectAs(userId: string) {
	const client = new Client({ name: 'test', version: '0.0.0' });
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
	await createMcpServer({ origin: 'http://squim.test', userId }).connect(serverTransport);
	await client.connect(clientTransport);

	return async (name: string, args: Record<string, unknown>) => {
		const result = await client.callTool({ name, arguments: args });
		const [content] = result.content as { type: 'text'; text: string }[];

		return { text: content.text, isError: Boolean(result.isError) };
	};
}

let call: Awaited<ReturnType<typeof connectAs>>;
let callAsBob: typeof call;
let alice: string;
let bob: string;

beforeAll(async () => {
	alice = createTestUser('alice');
	bob = createTestUser('bob');
	call = await connectAs(alice);
	callAsBob = await connectAs(bob);
});

const sampleScene = {
	title: 'Payments',
	nodes: [
		{ id: 'api', label: 'API' },
		{ id: 'db', label: 'Database', shape: 'cylinder', tone: 'blue' }
	],
	edges: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes', style: 'dashed' }]
};

const canvasUrl = /http:\/\/squim\.test\/([a-z0-9]{12})/;

async function createSample(key: string, as = call) {
	const result = await as('diagram_create', { key, message: 'init', scene: sampleScene });
	return { ...result, id: result.text.match(canvasUrl)![1] };
}

describe('MCP tools', () => {
	it('creates a diagram and returns its outline with the live canvas URL', async () => {
		const { text, isError, id } = await createSample('create');

		expect(isError).toBe(false);
		expect(text).toContain('Saved revision 1.');
		expect(text).toContain(`id: ${id} · key: create · revision: 1`);
		expect(text).toContain('db: "Database" [cylinder, blue]');
		expect(text).toContain('api-db: api -> db "writes" [dashed]');
	});

	it('deletes a diagram by id for its owner', async () => {
		const { id } = await createSample('delete');

		const deleted = await call('artifact_delete', { id });
		const after = await call('diagram_get', { id });

		expect(deleted).toMatchObject({ isError: false });
		expect(deleted.text).toContain(`Deleted diagram ${id}`);
		expect(after).toMatchObject({ isError: true });
		expect(after.text).toContain('NOT_FOUND');
	});

	it("keeps other users' diagrams invisible, even public ones, and lets them reuse the key", async () => {
		const { id } = await createSample('shared');
		expect(setVisibility(id, alice, true)?.public).toBe(true);

		const found = await callAsBob('artifact_find', {});
		const lookups = await Promise.all([
			callAsBob('diagram_get', { id }),
			callAsBob('diagram_export', { id }),
			callAsBob('artifact_delete', { id }),
			callAsBob('diagram_edit', {
				id,
				baseRevision: 1,
				message: 'hijack',
				ops: [{ op: 'setTitle', title: 'Mine now' }]
			})
		]);
		const bobsOwn = await createSample('shared', callAsBob);
		const aliceView = await call('diagram_get', { id });

		expect(found.text).not.toContain(id);
		for (const lookup of lookups) {
			expect(lookup.isError).toBe(true);
			expect(lookup.text).toContain('NOT_FOUND');
		}
		expect(bobsOwn.text).toContain('Saved revision 1.');
		expect(bobsOwn.id).not.toBe(id);
		expect(aliceView.text).toContain('# Payments');
		expect(aliceView.text).toContain('revision: 1');
	});

	it('returns the existing diagram when a create is retried with the same key and scene', async () => {
		const { id } = await createSample('retry');

		const retry = await createSample('retry');
		const clash = await call('diagram_create', {
			key: 'retry',
			message: 'other',
			scene: { ...sampleScene, title: 'Other' }
		});

		expect(retry.isError).toBe(false);
		expect(retry.text).toContain('already exists with identical content');
		expect(retry.id).toBe(id);
		expect(clash.isError).toBe(true);
		expect(clash.text).toContain('KEY_EXISTS');
		expect(clash.text).toContain(id);
	});

	it('finds diagrams by key or title and reports their ids', async () => {
		const { id } = await createSample('findable-key');

		const byKey = await call('artifact_find', { query: 'FINDABLE' });
		const byTitle = await call('artifact_find', { query: 'payments' });

		expect(byKey.text).toContain(`${id} (diagram, key findable-key)`);
		expect(byTitle.text).toContain(id);
	});

	it('rejects a key passed where a diagram id is expected', async () => {
		await createSample('not-an-id');

		const { text, isError } = await call('diagram_get', { id: 'not-an-id' });

		expect(isError).toBe(true);
		expect(text).toContain('Use artifact_find');
	});

	it('keeps fields the patch did not send', async () => {
		const { id } = await createSample('patch');

		const { text, isError } = await call('diagram_edit', {
			id,
			baseRevision: 1,
			message: 'rename',
			ops: [
				{ op: 'updateNode', id: 'db', patch: { label: 'Ledger' } },
				{ op: 'updateEdge', id: 'api-db', patch: { label: 'appends' } }
			]
		});

		expect(isError).toBe(false);
		expect(text).toContain('Saved revision 2.');
		expect(text).toContain('db: "Ledger" [cylinder, blue]');
		expect(text).toContain('api-db: api -> db "appends" [dashed]');
	});

	it('saves nothing when an edit is based on a stale revision', async () => {
		const { id } = await createSample('stale');
		await call('diagram_edit', {
			id,
			baseRevision: 1,
			message: 'first',
			ops: [{ op: 'setTitle', title: 'First' }]
		});

		const stale = await call('diagram_edit', {
			id,
			baseRevision: 1,
			message: 'second',
			ops: [{ op: 'setTitle', title: 'Second' }]
		});
		const current = await call('diagram_get', { id });

		expect(stale.isError).toBe(true);
		expect(stale.text).toContain('REVISION_CONFLICT');
		expect(current.text).toContain('# First');
		expect(current.text).toContain('revision: 2');
	});

	it('saves nothing when any op in an edit is invalid', async () => {
		const { id } = await createSample('invalid');

		const edit = await call('diagram_edit', {
			id,
			baseRevision: 1,
			message: 'broken',
			ops: [
				{ op: 'setTitle', title: 'Changed' },
				{ op: 'removeNode', id: 'missing' }
			]
		});
		const current = await call('diagram_get', { id });

		expect(edit.isError).toBe(true);
		expect(edit.text).toContain('Nothing saved.');
		expect(edit.text).toContain('NOT_FOUND (missing)');
		expect(current.text).toContain('# Payments');
		expect(current.text).toContain('revision: 1');
	});

	it('exports a standalone SVG document', async () => {
		const { id } = await createSample('export');

		const { text, isError } = await call('diagram_export', { id });
		const svg = text.slice(text.indexOf('<?xml'));

		expect(isError).toBe(false);
		expect(text).toMatch(/http:\/\/squim\.test\/[a-z0-9]{12}\.svg\?revision=1/);
		expect(svg).toMatch(/^<\?xml[^>]*>\n<svg[\s\S]*<\/svg>$/);
		expect(svg).toContain('Database');
		expect(svg).not.toContain('<!--');
	});

	it('draws icons by key, removes them with null and rejects unknown keys', async () => {
		const { id } = await createSample('icons');

		const added = await call('diagram_edit', {
			id,
			baseRevision: 1,
			message: 'icons',
			ops: [{ op: 'updateNode', id: 'db', patch: { icon: 'postgresql' } }]
		});
		const exported = await call('diagram_export', { id });
		const unknown = await call('diagram_edit', {
			id,
			baseRevision: 2,
			message: 'unknown',
			ops: [{ op: 'updateNode', id: 'api', patch: { icon: 'not-an-icon' } }]
		});
		const removed = await call('diagram_edit', {
			id,
			baseRevision: 2,
			message: 'remove',
			ops: [{ op: 'updateNode', id: 'db', patch: { icon: null } }]
		});

		expect(added.text).toContain('db: "Database" [cylinder, blue, icon postgresql]');
		expect(exported.text).toContain('viewBox="0 0 24 24"');
		expect(unknown.isError).toBe(true);
		expect(removed.text).toContain('db: "Database" [cylinder, blue]\n');
	});

	it('lets an editor find, read, edit and export a shared diagram, naming its owner, but not delete it', async () => {
		const { id } = await createSample('team-shared');
		addEditor(id, alice, emailOf(bob));

		const found = await callAsBob('artifact_find', { query: 'team-shared' });
		const read = await callAsBob('diagram_get', { id });
		const edit = await callAsBob('diagram_edit', {
			id,
			baseRevision: 1,
			message: 'rename',
			ops: [{ op: 'setTitle', title: 'Edited by Bob' }]
		});
		const exported = await callAsBob('diagram_export', { id, revision: 1 });
		const deleted = await callAsBob('artifact_delete', { id });

		expect(found.text).toContain(`${id} (diagram, key team-shared, shared by "alice")`);
		expect(read.text).toContain('# Payments');
		expect(read.text).toContain(`key: team-shared · owner: "alice" (shared with you) ·`);
		expect(edit.text).toContain('Saved revision 2.');
		expect(edit.text).toContain('owner: "alice" (shared with you)');
		expect(exported.isError).toBe(false);
		expect(deleted).toMatchObject({ isError: true });
		expect(deleted.text).toContain('NOT_FOUND');

		const ownersRead = await call('diagram_get', { id });
		expect(ownersRead.text).toContain('# Edited by Bob');
		expect(ownersRead.text).not.toContain('shared with you');
	});

	it('cuts a removed editor off at once', async () => {
		const { id } = await createSample('team-revoked');
		addEditor(id, alice, emailOf(bob));
		removeEditor(id, alice, bob);

		const read = await callAsBob('diagram_get', { id });

		expect(read.isError).toBe(true);
		expect(read.text).toContain('NOT_FOUND');
	});
});

const documentUrl = /Live document: http:\/\/squim\.test\/([a-z0-9]{12})/;

async function createDocument(key: string, content = '# Handbook\n\nWelcome aboard.', as = call) {
	const result = await as('markdown_create', { key, message: 'init', content });
	return { ...result, id: result.text.match(documentUrl)![1] };
}

describe('markdown MCP tools', () => {
	it('creates a document and reads it back verbatim under a header with its download URL', async () => {
		const created = await createDocument('md-create');
		const read = await call('markdown_get', { id: created.id });

		expect(created.text).toContain('Saved revision 1.');
		expect(created.text).toContain(`# Handbook\nid: ${created.id} · key: md-create · revision: 1`);
		expect(read.isError).toBe(false);
		expect(read.text).toContain(`Download: http://squim.test/${created.id}.md?revision=1`);
		expect(read.text.endsWith('\n\n# Handbook\n\nWelcome aboard.')).toBe(true);
	});

	it('returns the existing document on a retried create, and refuses other content under its key', async () => {
		const { id } = await createDocument('md-retry');

		const retry = await createDocument('md-retry');
		const clash = await call('markdown_create', {
			key: 'md-retry',
			message: 'x',
			content: 'Other'
		});

		expect(retry.text).toContain('already exists with identical content');
		expect(retry.id).toBe(id);
		expect(clash.isError).toBe(true);
		expect(clash.text).toContain('KEY_EXISTS');
		expect(clash.text).toContain(id);
	});

	it('saves nothing when a short document would render to an enormous page', async () => {
		const content = 'a|'.repeat(100) + '\n' + ':-:|'.repeat(100) + '\n' + 'x\n'.repeat(700);
		const created = await call('markdown_create', { key: 'md-amplified', message: 'x', content });
		const found = await call('artifact_find', { query: 'md-amplified' });

		expect(created.isError).toBe(true);
		expect(created.text).toContain('Nothing saved.\n- TOO_LONG');
		expect(found.text).not.toContain('key md-amplified');
	});

	it('edits with replace ops, and saves nothing when an op fails or the base is stale', async () => {
		const { id } = await createDocument('md-edit');

		const edit = await call('markdown_edit', {
			id,
			baseRevision: 1,
			message: 'greet',
			ops: [{ op: 'replace', find: 'Welcome aboard.', replace: 'Hello.' }]
		});
		const broken = await call('markdown_edit', {
			id,
			baseRevision: 2,
			message: 'broken',
			ops: [
				{ op: 'replace', find: 'Hello.', replace: 'Hi.' },
				{ op: 'replace', find: 'missing', replace: 'x' }
			]
		});
		const stale = await call('markdown_edit', {
			id,
			baseRevision: 1,
			message: 'stale',
			ops: [{ op: 'write', content: 'Overwritten' }]
		});
		const current = await call('markdown_get', { id });

		expect(edit.text).toContain('Saved revision 2.');
		expect(broken.isError).toBe(true);
		expect(broken.text).toContain('NO_MATCH (op 2)');
		expect(stale.isError).toBe(true);
		expect(stale.text).toContain('REVISION_CONFLICT');
		expect(stale.text).toContain('# Handbook\n\nHello.');
		expect(current.text).toContain('revision: 2');
		expect(current.text.endsWith('Hello.')).toBe(true);
	});

	it('finds both kinds, filtered by kind', async () => {
		const diagram = await createSample('find-kinds');
		const document = await createDocument('find-kinds', '# Kinds\n\nfour words in here');

		const both = await call('artifact_find', { query: 'find-kinds' });
		const documents = await call('artifact_find', { query: 'find-kinds', kind: 'markdown' });

		expect(both.text).toContain(`${diagram.id} (diagram, key find-kinds)`);
		expect(both.text).toContain(
			`${document.id} (markdown, key find-kinds): "Kinds" · revision 1 · 6 words`
		);
		expect(documents.text).not.toContain(diagram.id);
		expect(documents.text).toContain(document.id);
	});

	it('points a tool of the wrong kind at the right one', async () => {
		const diagram = await createSample('wrong-kind');
		const document = await createDocument('wrong-kind');

		const asDocument = await call('markdown_get', { id: diagram.id });
		const asDiagram = await call('diagram_edit', {
			id: document.id,
			baseRevision: 1,
			message: 'x',
			ops: [{ op: 'setTitle', title: 'x' }]
		});

		expect(asDocument).toMatchObject({ isError: true });
		expect(asDocument.text).toContain(`NOT_FOUND: "${diagram.id}" is a diagram; use diagram_get`);
		expect(asDiagram.text).toContain(
			`NOT_FOUND: "${document.id}" is a markdown document; use markdown_get`
		);
	});

	it("keeps another user's document NOT_FOUND everywhere, even when public", async () => {
		const { id } = await createDocument('md-private');
		setVisibility(id, alice, true);

		const found = await callAsBob('artifact_find', {});
		const lookups = await Promise.all([
			callAsBob('markdown_get', { id }),
			callAsBob('diagram_get', { id }),
			callAsBob('artifact_delete', { id }),
			callAsBob('markdown_edit', {
				id,
				baseRevision: 1,
				message: 'hijack',
				ops: [{ op: 'write', content: 'Mine now' }]
			})
		]);

		expect(found.text).not.toContain(id);
		for (const lookup of lookups) {
			expect(lookup.isError).toBe(true);
			expect(lookup.text).toBe(`NOT_FOUND: No artifact with id "${id}"`);
		}
	});

	it('names the quoted owner of a shared document, which the editor can edit but not delete', async () => {
		const { id } = await createDocument('md-shared');
		addEditor(id, alice, emailOf(bob));

		const read = await callAsBob('markdown_get', { id });
		const edit = await callAsBob('markdown_edit', {
			id,
			baseRevision: 1,
			message: 'sign',
			ops: [{ op: 'replace', find: 'aboard.', replace: 'aboard, from Bob.' }]
		});
		const deleted = await callAsBob('artifact_delete', { id });
		const ownerDeletes = await call('artifact_delete', { id });

		expect(read.text).toContain('key: md-shared · owner: "alice" (shared with you) · revision: 1');
		expect(edit.text).toContain('Saved revision 2.');
		expect(deleted.isError).toBe(true);
		expect(ownerDeletes.text).toContain(`Deleted markdown document ${id}`);
	});
});
