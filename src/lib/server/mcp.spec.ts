import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createMcpServer } from './mcp.ts';

// Keeps tests from reading or overwriting the developer's .data/diagrams.json.
vi.mock('node:fs', () => ({
	mkdirSync: vi.fn(),
	writeFileSync: vi.fn(),
	readFileSync: vi.fn(() => {
		throw new Error('no saved data');
	})
}));

const client = new Client({ name: 'test', version: '0.0.0' });

beforeAll(async () => {
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
	await createMcpServer('http://squim.test').connect(serverTransport);
	await client.connect(clientTransport);
});

async function call(name: string, args: Record<string, unknown>) {
	const result = await client.callTool({ name, arguments: args });
	const [content] = result.content as { type: 'text'; text: string }[];

	return { text: content.text, isError: Boolean(result.isError) };
}

async function createSample(key: string) {
	return call('diagram_create', {
		key,
		message: 'init',
		scene: {
			title: 'Payments',
			nodes: [
				{ id: 'api', label: 'API' },
				{ id: 'db', label: 'Database', shape: 'cylinder', tone: 'blue' }
			],
			edges: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes', style: 'dashed' }]
		}
	});
}

describe('MCP tools', () => {
	it('creates a diagram and returns its outline with the live canvas URL', async () => {
		const { text, isError } = await createSample('create');

		expect(isError).toBe(false);
		expect(text).toContain('Saved revision 1.');
		expect(text).toContain('http://squim.test/d/create');
		expect(text).toContain('db: "Database" [cylinder, blue]');
		expect(text).toContain('api-db: api -> db "writes" [dashed]');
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
		expect(text).toContain('http://squim.test/d/export.svg?revision=1');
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
