import { describe, expect, it, vi } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { commitRevision, createDiagram, getSnapshot, nextChange } from './store.ts';

// Keeps tests from reading or overwriting the developer's .data/diagrams.json.
vi.mock('node:fs', () => ({
	mkdirSync: vi.fn(),
	writeFileSync: vi.fn(),
	readFileSync: vi.fn(() => {
		throw new Error('no saved data');
	})
}));

const scene = (title: string, nodeIds: string[] = ['a']) =>
	sceneSchema.parse({ title, nodes: nodeIds.map((id) => ({ id, label: id.toUpperCase() })) });

describe('createDiagram', () => {
	it('is idempotent for the same key and scene, but refuses to overwrite a different scene', async () => {
		const first = await createDiagram('create-retry', 'init', scene('One'));
		const retry = await createDiagram('create-retry', 'init', scene('One'));
		const clash = await createDiagram('create-retry', 'init', scene('Two'));

		expect(first.status).toBe('saved');
		expect(retry.status).toBe('existing');
		expect(clash).toMatchObject({ status: 'error', code: 'KEY_EXISTS' });
		expect(getSnapshot('create-retry')?.title).toBe('One');
	});
});

describe('commitRevision', () => {
	it('appends a revision and keeps earlier ones readable', async () => {
		await createDiagram('history', 'init', scene('V1'));
		const result = await commitRevision('history', 1, 'rename', scene('V2'));

		expect(result).toMatchObject({ status: 'saved', revision: { n: 2 } });
		expect(getSnapshot('history')?.title).toBe('V2');
		expect(getSnapshot('history', 1)?.title).toBe('V1');
	});

	it('does not create a revision when the scene is unchanged', async () => {
		await createDiagram('noop', 'init', scene('Same'));
		const result = await commitRevision('noop', 1, 'nothing', scene('Same'));

		expect(result).toMatchObject({ status: 'noop', revision: { n: 1 } });
	});

	it('lets only one of two concurrent edits on the same base revision land', async () => {
		await createDiagram('race', 'init', scene('Base'));

		const results = await Promise.all([
			commitRevision('race', 1, 'left', scene('Left', ['a', 'b'])),
			commitRevision('race', 1, 'right', scene('Right', ['a', 'c']))
		]);

		expect(results.map((r) => r.status).sort()).toEqual(['error', 'saved']);
		expect(results.find((r) => r.status === 'error')).toMatchObject({ code: 'REVISION_CONFLICT' });
		expect(getSnapshot('race')?.n).toBe(2);
	});
});

describe('nextChange', () => {
	it('resolves only for a new revision of the watched diagram', async () => {
		await createDiagram('watched', 'init', scene('W1'));
		await createDiagram('other', 'init', scene('O1'));

		const watched = nextChange('watched');
		const any = nextChange('*');

		await commitRevision('other', 1, 'edit', scene('O2'));
		await expect(any).resolves.toBe('other');

		await commitRevision('watched', 1, 'edit', scene('W2'));
		await expect(watched).resolves.toBe('watched');
	});

	it('rejects when the watcher disconnects', async () => {
		const controller = new AbortController();
		const change = nextChange('*', controller.signal);

		controller.abort(new Error('closed'));

		await expect(change).rejects.toThrow('closed');
	});
});
