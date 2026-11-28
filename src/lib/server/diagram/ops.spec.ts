import { describe, expect, it } from 'vitest';
import { sceneSchema, type Scene } from '#lib/diagram/schema.js';
import { applyOps, sceneLimits, validateScene } from './ops.ts';

function baseScene(): Scene {
	return sceneSchema.parse({
		title: 'System',
		groups: [
			{ id: 'outer', label: 'Outer' },
			{ id: 'inner', label: 'Inner', parent: 'outer' }
		],
		nodes: [
			{ id: 'api', label: 'API', description: 'Public API', shape: 'pill', tone: 'blue' },
			{ id: 'db', label: 'DB', shape: 'cylinder', parent: 'inner' },
			{ id: 'cache', label: 'Cache', parent: 'inner' }
		],
		edges: [
			{ id: 'api-db', from: 'api', to: 'db', label: 'reads' },
			{ id: 'api-cache', from: 'api', to: 'cache' }
		]
	});
}

describe('applyOps', () => {
	it('changes only the patched fields and removes fields patched with null', () => {
		const { scene } = applyOps(baseScene(), [
			{ op: 'updateNode', id: 'api', patch: { label: 'Gateway', description: null } }
		]);

		expect(scene?.nodes.find((n) => n.id === 'api')).toEqual({
			id: 'api',
			label: 'Gateway',
			shape: 'pill',
			tone: 'blue'
		});
	});

	it('moves a node out of its group when parent is patched with null', () => {
		const { scene } = applyOps(baseScene(), [
			{ op: 'updateNode', id: 'db', patch: { parent: null } }
		]);

		expect(scene?.nodes.find((n) => n.id === 'db')?.parent).toBeUndefined();
	});

	it('removes the edges of a removed node', () => {
		const { scene } = applyOps(baseScene(), [{ op: 'removeNode', id: 'db' }]);

		expect(scene?.edges.map((e) => e.id)).toEqual(['api-cache']);
	});

	it('moves the children of a removed group to its parent group', () => {
		const { scene } = applyOps(baseScene(), [{ op: 'removeGroup', id: 'inner' }]);

		expect(scene?.groups.map((g) => g.id)).toEqual(['outer']);
		expect(scene?.nodes.filter((n) => n.parent === 'outer').map((n) => n.id)).toEqual([
			'db',
			'cache'
		]);
	});

	it('applies ops in order, so later ops can reference earlier additions', () => {
		const { scene, errors } = applyOps(baseScene(), [
			{ op: 'addGroup', group: { id: 'edge', label: 'Edge', tone: 'neutral' } },
			{ op: 'addNode', node: { id: 'cdn', label: 'CDN', shape: 'rect', tone: 'neutral' } },
			{ op: 'updateNode', id: 'cdn', patch: { parent: 'edge' } },
			{
				op: 'addEdge',
				edge: { id: 'cdn-api', from: 'cdn', to: 'api', style: 'solid', arrow: 'end' }
			}
		]);

		expect(errors).toEqual([]);
		expect(scene?.nodes.find((n) => n.id === 'cdn')?.parent).toBe('edge');
	});

	it('rejects the whole batch and reports every error when any op fails', () => {
		const original = baseScene();
		const result = applyOps(original, [
			{ op: 'setTitle', title: 'Renamed' },
			{ op: 'updateNode', id: 'missing', patch: { label: 'X' } },
			{ op: 'removeEdge', id: 'also-missing' },
			{
				op: 'addEdge',
				edge: { id: 'dangling', from: 'api', to: 'nowhere', style: 'solid', arrow: 'end' }
			}
		]);

		expect(result.scene).toBeUndefined();
		expect(result.errors.map((e) => [e.code, e.id])).toEqual([
			['NOT_FOUND', 'missing'],
			['NOT_FOUND', 'also-missing'],
			['UNKNOWN_REF', 'dangling']
		]);
		expect(original).toEqual(baseScene());
	});
});

describe('validateScene', () => {
	it('accepts a consistent scene', () => {
		expect(validateScene(baseScene())).toEqual([]);
	});

	it('rejects ids reused across nodes, groups and edges', () => {
		const scene = baseScene();
		scene.edges.push({ id: 'outer', from: 'api', to: 'db', style: 'solid', arrow: 'end' });

		expect(validateScene(scene)).toMatchObject([{ code: 'DUPLICATE_ID', id: 'outer' }]);
	});

	it('rejects parents that are not groups', () => {
		const scene = baseScene();
		scene.nodes[0].parent = 'db';

		expect(validateScene(scene)).toMatchObject([{ code: 'UNKNOWN_REF', id: 'api' }]);
	});

	it('rejects edges that connect to a group', () => {
		const scene = baseScene();
		scene.edges.push({ id: 'to-group', from: 'api', to: 'outer', style: 'solid', arrow: 'end' });

		expect(validateScene(scene)).toMatchObject([{ code: 'UNKNOWN_REF', id: 'to-group' }]);
	});

	it('rejects groups nested inside themselves', () => {
		const scene = baseScene();
		scene.groups[0].parent = 'inner';

		expect(validateScene(scene).map((i) => i.code)).toEqual(['PARENT_CYCLE', 'PARENT_CYCLE']);
	});

	it('refuses an edit that grows the scene past the node limit', () => {
		const ops = Array.from({ length: sceneLimits.nodes }, (_, i) => ({
			op: 'addNode' as const,
			node: { id: `extra-${i}`, label: 'Extra', shape: 'rect' as const, tone: 'neutral' as const }
		}));

		expect(applyOps(baseScene(), ops).errors).toMatchObject([{ code: 'TOO_LARGE' }]);
	});

	it('lets an edit shrink a scene that is already past the node limit, but not grow it', () => {
		const oversized = baseScene();
		for (let i = 0; i < sceneLimits.nodes; i++) {
			oversized.nodes.push({ id: `extra-${i}`, label: 'Extra', shape: 'rect', tone: 'neutral' });
		}
		const extra = { id: 'more', label: 'More', shape: 'rect' as const, tone: 'neutral' as const };

		expect(applyOps(oversized, [{ op: 'removeNode', id: 'extra-0' }]).errors).toEqual([]);
		expect(applyOps(oversized, [{ op: 'addNode', node: extra }]).errors).toMatchObject([
			{ code: 'TOO_LARGE' }
		]);
	});
});
