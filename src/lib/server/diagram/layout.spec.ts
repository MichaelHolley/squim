import { describe, expect, it } from 'vitest';
import { sceneSchema, type Box } from '#lib/diagram/schema.js';
import { layoutScene } from './layout.ts';

const contains = (outer: Box, inner: Box) =>
	inner.x >= outer.x &&
	inner.y >= outer.y &&
	inner.x + inner.w <= outer.x + outer.w &&
	inner.y + inner.h <= outer.y + outer.h;

describe('layoutScene', () => {
	it('places nested elements inside their groups, in canvas coordinates', async () => {
		const scene = sceneSchema.parse({
			title: 'Nested',
			groups: [
				{ id: 'outer', label: 'Outer' },
				{ id: 'inner', label: 'Inner', parent: 'outer' }
			],
			nodes: [
				{ id: 'client', label: 'Client' },
				{ id: 'api', label: 'API', parent: 'outer' },
				{ id: 'db', label: 'DB', shape: 'cylinder', parent: 'inner' }
			],
			edges: [
				{ id: 'client-api', from: 'client', to: 'api', label: 'calls' },
				{ id: 'api-db', from: 'api', to: 'db' }
			]
		});

		const layout = await layoutScene(scene);

		expect(Object.keys(layout.nodes).sort()).toEqual(['api', 'client', 'db']);
		expect(Object.keys(layout.groups).sort()).toEqual(['inner', 'outer']);
		expect(Object.keys(layout.edges).sort()).toEqual(['api-db', 'client-api']);

		expect(contains(layout.groups.outer, layout.groups.inner)).toBe(true);
		expect(contains(layout.groups.outer, layout.nodes.api)).toBe(true);
		expect(contains(layout.groups.inner, layout.nodes.db)).toBe(true);
		expect(contains(layout.groups.outer, layout.nodes.client)).toBe(false);
	});

	it('routes an edge closing a cycle directly back, starting at its source', async () => {
		const scene = sceneSchema.parse({
			title: 'Webhook',
			groups: [{ id: 'cluster', label: 'Cluster' }],
			nodes: [
				{ id: 'client', label: 'Client' },
				{ id: 'api', label: 'API', parent: 'cluster' },
				{ id: 'worker', label: 'Worker', parent: 'cluster' }
			],
			edges: [
				{ id: 'request', from: 'client', to: 'api' },
				{ id: 'job', from: 'api', to: 'worker' },
				{ id: 'webhook', from: 'api', to: 'client' }
			]
		});

		const layout = await layoutScene(scene);
		const { client, api } = layout.nodes;
		const points = layout.edges.webhook.points;

		expect(api.x).toBeGreaterThan(client.x + client.w);
		expect(points[0].x).toBe(api.x);
		expect(points.at(-1)!.x).toBe(client.x + client.w);
		expect(Math.max(...points.map((p) => p.x))).toBeLessThanOrEqual(api.x);
	});

	it('routes an edge back into an earlier group directly, not around it', async () => {
		const scene = sceneSchema.parse({
			title: 'Admission',
			groups: [
				{ id: 'cluster', label: 'Cluster' },
				{ id: 'security', label: 'Security' }
			],
			nodes: [
				{ id: 'sandbox', label: 'Sandbox', parent: 'cluster' },
				{ id: 'deployer', label: 'Deployer', parent: 'cluster' },
				{ id: 'identity', label: 'Identity', parent: 'security' },
				{ id: 'policy', label: 'Policy', parent: 'security' }
			],
			edges: [
				{ id: 'impersonates', from: 'sandbox', to: 'identity' },
				{ id: 'admit', from: 'policy', to: 'deployer' }
			]
		});

		const layout = await layoutScene(scene);
		const { cluster, security } = layout.groups;
		const points = layout.edges.admit.points;
		const ys = points.map((p) => p.y);

		expect(security.x).toBeGreaterThan(cluster.x + cluster.w);
		expect(points[0].x).toBe(layout.nodes.policy.x);
		expect(points.at(-1)!.x).toBe(layout.nodes.deployer.x + layout.nodes.deployer.w);
		expect(Math.min(...ys)).toBeGreaterThanOrEqual(Math.min(cluster.y, security.y));
		expect(Math.max(...ys)).toBeLessThanOrEqual(
			Math.max(cluster.y + cluster.h, security.y + security.h)
		);
	});

	it('places the target of a reverseLayout edge first, keeping the route from source to target', async () => {
		const scene = sceneSchema.parse({
			title: 'Lease',
			nodes: [
				{ id: 'orchestrator', label: 'Orchestrator' },
				{ id: 'worker', label: 'Worker' }
			],
			edges: [{ id: 'lease', from: 'worker', to: 'orchestrator', reverseLayout: true }]
		});

		const layout = await layoutScene(scene);
		const { orchestrator, worker } = layout.nodes;
		const points = layout.edges.lease.points;

		expect(worker.x).toBeGreaterThan(orchestrator.x + orchestrator.w);
		expect(points[0].x).toBe(worker.x);
		expect(points.at(-1)!.x).toBe(orchestrator.x + orchestrator.w);
	});

	it('places start and end labels at their own ends, also on reversed edges', async () => {
		const scene = sceneSchema.parse({
			title: 'Ownership',
			nodes: [
				{ id: 'user', label: 'User' },
				{ id: 'order', label: 'Order' }
			],
			edges: [
				{ id: 'places', from: 'user', to: 'order', startLabel: '1', endLabel: '0..*' },
				{
					id: 'placed-by',
					from: 'order',
					to: 'user',
					startLabel: '0..*',
					endLabel: '1',
					reverseLayout: true
				}
			]
		});

		const layout = await layoutScene(scene);
		const { user, order } = layout.nodes;

		for (const edge of [layout.edges.places, layout.edges['placed-by']]) {
			const [start, end] = [edge.points[0], edge.points.at(-1)!];
			const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
				Math.hypot(a.x - b.x, a.y - b.y);

			expect(distance(edge.startLabelPos!, start)).toBeLessThan(distance(edge.startLabelPos!, end));
			expect(distance(edge.endLabelPos!, end)).toBeLessThan(distance(edge.endLabelPos!, start));
		}
		expect(order.x).toBeGreaterThan(user.x + user.w);
	});

	it('centers nodes of different widths within their layer', async () => {
		const scene = sceneSchema.parse({
			title: 'Fan-out',
			groups: [{ id: 'services', label: 'Services' }],
			nodes: [
				{ id: 'gateway', label: 'Gateway' },
				{ id: 'wide', label: 'A Much Wider Service', parent: 'services' },
				{ id: 'mid', label: 'Mid Service', parent: 'services' },
				{ id: 'narrow', label: 'Tiny', parent: 'services' },
				{ id: 'db', label: 'DB' }
			],
			edges: [
				{ id: 'g-wide', from: 'gateway', to: 'wide' },
				{ id: 'g-mid', from: 'gateway', to: 'mid' },
				{ id: 'g-narrow', from: 'gateway', to: 'narrow' },
				{ id: 'mid-db', from: 'mid', to: 'db' }
			]
		});

		const layout = await layoutScene(scene);
		const centerX = (box: Box) => box.x + box.w / 2;
		const { wide, mid, narrow } = layout.nodes;

		expect(narrow.w).toBeLessThan(wide.w);
		expect(centerX(mid)).toBeCloseTo(centerX(wide));
		expect(centerX(narrow)).toBeCloseTo(centerX(wide));
	});

	it('flows in the scene direction', async () => {
		const flow = (direction: 'RIGHT' | 'DOWN') =>
			layoutScene(
				sceneSchema.parse({
					title: 'Flow',
					direction,
					nodes: [
						{ id: 'a', label: 'A' },
						{ id: 'b', label: 'B' }
					],
					edges: [{ id: 'a-b', from: 'a', to: 'b' }]
				})
			);

		const right = await flow('RIGHT');
		const down = await flow('DOWN');

		expect(right.nodes.b.x).toBeGreaterThan(right.nodes.a.x + right.nodes.a.w);
		expect(down.nodes.b.y).toBeGreaterThan(down.nodes.a.y + down.nodes.a.h);
	});
});
