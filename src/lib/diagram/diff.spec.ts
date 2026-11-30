import { describe, expect, it } from 'vitest';
import { diffScenes } from './diff.ts';
import { sceneSchema } from './schema.ts';

const before = sceneSchema.parse({
	title: 'Before',
	nodes: [
		{ id: 'api', label: 'API' },
		{ id: 'db', label: 'Database', shape: 'cylinder' },
		{ id: 'cache', label: 'Cache' }
	],
	groups: [{ id: 'backend', label: 'Backend' }],
	edges: [
		{ id: 'reads', from: 'api', to: 'db', label: 'SQL' },
		{ id: 'hits', from: 'api', to: 'cache' }
	]
});

describe('diffScenes', () => {
	it('marks added and changed elements and names removed ones', () => {
		const after = sceneSchema.parse({
			title: 'After',
			nodes: [
				{ id: 'api', label: 'API', tone: 'blue' },
				{ id: 'db', label: 'Database', shape: 'cylinder', parent: 'backend' },
				{ id: 'queue', label: 'Queue' }
			],
			groups: [{ id: 'backend', label: 'Backend' }],
			edges: [
				{ id: 'reads', from: 'api', to: 'db', label: 'SQL' },
				{ id: 'sends', from: 'api', to: 'queue' }
			]
		});

		expect(diffScenes(before, after)).toEqual({
			nodes: { api: 'changed', db: 'changed', queue: 'added' },
			groups: {},
			edges: { sends: 'added' },
			removed: [
				{ kind: 'node', id: 'cache', name: 'Cache' },
				{ kind: 'edge', id: 'hits', name: 'API → Cache' }
			]
		});
	});

	it('ignores element order, field order and fields left undefined', () => {
		const reordered = {
			...before,
			nodes: before.nodes.toReversed().map((node) => ({ description: undefined, ...node })),
			edges: before.edges.map(({ id, ...rest }) => ({ ...rest, id }))
		};

		expect(diffScenes(before, reordered)).toEqual({
			nodes: {},
			groups: {},
			edges: {},
			removed: []
		});
	});
});
