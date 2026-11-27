import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestUser } from '#lib/server/db/test-users.js';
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

beforeAll(async () => {
	call = await connectAs(createTestUser('alice'));
	callAsBob = await connectAs(createTestUser('bob'));
});

const sampleScene = {
	title: 'Payments',
	nodes: [
		{ id: 'api', label: 'API' },
		{ id: 'db', label: 'Database', shape: 'cylinder', tone: 'blue' }
	],
	edges: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes', style: 'dashed' }]
};

async function createSample(key: string, as = call) {
	return as('diagram_create', { key, message: 'init', scene: sampleScene });
}

const canvasUrl = /http:\/\/squim\.test\/[a-z0-9]{12}/;

describe('MCP tools', () => {
	it('creates a diagram and returns its outline with the live canvas URL', async () => {
		const { text, isError } = await createSample('create');

		expect(isError).toBe(false);
		expect(text).toContain('Saved revision 1.');
		expect(text).toMatch(canvasUrl);
		expect(text).toContain('db: "Database" [cylinder, blue]');
		expect(text).toContain('api-db: api -> db "writes" [dashed]');
	});

	it("keeps other users' diagrams invisible and lets them reuse the key", async () => {
		const created = await createSample('private');
		const aliceUrl = created.text.match(canvasUrl)?.[0];

		const found = await callAsBob('diagram_find', {});
		const lookups = await Promise.all([
			callAsBob('diagram_get', { key: 'private' }),
			callAsBob('diagram_export', { key: 'private' }),
			callAsBob('diagram_edit', {
				key: 'private',
				baseRevision: 1,
				message: 'hijack',
				ops: [{ op: 'setTitle', title: 'Mine now' }]
			})
		]);
		const bobsOwn = await createSample('private', callAsBob);
		const aliceView = await call('diagram_get', { key: 'private' });

		expect(found.text).not.toContain(aliceUrl);
		for (const lookup of lookups) {
			expect(lookup.isError).toBe(true);
			expect(lookup.text).toContain('NOT_FOUND');
		}
		expect(bobsOwn.text).toContain('Saved revision 1.');
		expect(bobsOwn.text.match(canvasUrl)?.[0]).not.toBe(aliceUrl);
		expect(aliceView.text).toContain('# Payments');
		expect(aliceView.text).toContain('revision: 1');
	});

	it('keeps fields the patch did not send', async () => {
		await createSample('patch');

		const { text, isError } = await call('diagram_edit', {
			key: 'patch',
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
		await createSample('stale');
		await call('diagram_edit', {
			key: 'stale',
			baseRevision: 1,
			message: 'first',
			ops: [{ op: 'setTitle', title: 'First' }]
		});

		const stale = await call('diagram_edit', {
			key: 'stale',
			baseRevision: 1,
			message: 'second',
			ops: [{ op: 'setTitle', title: 'Second' }]
		});
		const current = await call('diagram_get', { key: 'stale' });

		expect(stale.isError).toBe(true);
		expect(stale.text).toContain('REVISION_CONFLICT');
		expect(current.text).toContain('# First');
		expect(current.text).toContain('revision: 2');
	});

	it('saves nothing when any op in an edit is invalid', async () => {
		await createSample('invalid');

		const edit = await call('diagram_edit', {
			key: 'invalid',
			baseRevision: 1,
			message: 'broken',
			ops: [
				{ op: 'setTitle', title: 'Changed' },
				{ op: 'removeNode', id: 'missing' }
			]
		});
		const current = await call('diagram_get', { key: 'invalid' });

		expect(edit.isError).toBe(true);
		expect(edit.text).toContain('Nothing saved.');
		expect(edit.text).toContain('NOT_FOUND (missing)');
		expect(current.text).toContain('# Payments');
		expect(current.text).toContain('revision: 1');
	});

	it('exports a standalone SVG document', async () => {
		await createSample('export');

		const { text, isError } = await call('diagram_export', { key: 'export' });
		const svg = text.slice(text.indexOf('<?xml'));

		expect(isError).toBe(false);
		expect(text).toMatch(/http:\/\/squim\.test\/[a-z0-9]{12}\.svg\?revision=1/);
		expect(svg).toMatch(/^<\?xml[^>]*>\n<svg[\s\S]*<\/svg>$/);
		expect(svg).toContain('Database');
		expect(svg).not.toContain('<!--');
	});

	it('draws icons by key, removes them with null and rejects unknown keys', async () => {
		await createSample('icons');

		const added = await call('diagram_edit', {
			key: 'icons',
			baseRevision: 1,
			message: 'icons',
			ops: [{ op: 'updateNode', id: 'db', patch: { icon: 'postgresql' } }]
		});
		const exported = await call('diagram_export', { key: 'icons' });
		const unknown = await call('diagram_edit', {
			key: 'icons',
			baseRevision: 2,
			message: 'unknown',
			ops: [{ op: 'updateNode', id: 'api', patch: { icon: 'not-an-icon' } }]
		});
		const removed = await call('diagram_edit', {
			key: 'icons',
			baseRevision: 2,
			message: 'remove',
			ops: [{ op: 'updateNode', id: 'db', patch: { icon: null } }]
		});

		expect(added.text).toContain('db: "Database" [cylinder, blue, icon postgresql]');
		expect(exported.text).toContain('viewBox="0 0 24 24"');
		expect(unknown.isError).toBe(true);
		expect(removed.text).toContain('db: "Database" [cylinder, blue]\n');
	});
});
