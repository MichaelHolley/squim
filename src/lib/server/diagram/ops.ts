import type { Op, Scene } from '#lib/diagram/schema.js';

export type DiagramIssue = { code: string; id?: string; message: string; fix: string };

type Collection = 'nodes' | 'groups' | 'edges';

// Layout runs on the server's only thread, so an unbounded scene would stall every user.
export const sceneLimits: Record<Collection, number> = { nodes: 150, groups: 50, edges: 300 };

export function applyOps(
	scene: Scene,
	ops: Op[]
): { scene: Scene; errors: [] } | { scene?: undefined; errors: DiagramIssue[] } {
	const next = structuredClone(scene);
	const errors: DiagramIssue[] = [];

	const notFound = (kind: Collection, id: string) =>
		errors.push({
			code: 'NOT_FOUND',
			id,
			message: `No ${kind.slice(0, -1)} with id "${id}"`,
			fix: `Check the outline from diagram_get for existing ${kind.slice(0, -1)} ids`
		});

	const update = <K extends Collection>(kind: K, id: string, patch: object) => {
		const item: Record<string, unknown> | undefined = next[kind].find((x) => x.id === id);
		if (!item) return notFound(kind, id);

		for (const [field, value] of Object.entries(patch)) {
			if (value === null) delete item[field];
			else if (value !== undefined) item[field] = value;
		}
	};

	const remove = (kind: Collection, id: string) => {
		const index = next[kind].findIndex((x) => x.id === id);
		if (index === -1) notFound(kind, id);
		else next[kind].splice(index, 1);
	};

	for (const op of ops) {
		switch (op.op) {
			case 'addNode':
				next.nodes.push(op.node);
				break;
			case 'updateNode':
				update('nodes', op.id, op.patch);
				break;
			case 'removeNode':
				remove('nodes', op.id);
				next.edges = next.edges.filter((e) => e.from !== op.id && e.to !== op.id);
				break;
			case 'addGroup':
				next.groups.push(op.group);
				break;
			case 'updateGroup':
				update('groups', op.id, op.patch);
				break;
			case 'removeGroup': {
				const parent = next.groups.find((g) => g.id === op.id)?.parent;
				remove('groups', op.id);
				for (const child of [...next.nodes, ...next.groups]) {
					if (child.parent === op.id) child.parent = parent;
				}
				break;
			}
			case 'addEdge':
				next.edges.push(op.edge);
				break;
			case 'updateEdge':
				update('edges', op.id, op.patch);
				break;
			case 'removeEdge':
				remove('edges', op.id);
				break;
			case 'setTitle':
				next.title = op.title;
				break;
			case 'setDirection':
				next.direction = op.direction;
				break;
		}
	}

	errors.push(...validateScene(next, scene));

	return errors.length ? { errors } : { scene: next, errors: [] };
}

/** `base` is the scene an edit started from: a collection already past its limit may stay or shrink, so diagrams saved before the limit can still be edited. */
export function validateScene(scene: Scene, base?: Scene): DiagramIssue[] {
	const oversized = (['nodes', 'groups', 'edges'] as const).filter(
		(kind) => scene[kind].length > Math.max(sceneLimits[kind], base?.[kind].length ?? 0)
	);
	if (oversized.length) {
		return oversized.map((kind) => ({
			code: 'TOO_LARGE',
			message: `The diagram has ${scene[kind].length} ${kind}, more than the ${sceneLimits[kind]} allowed`,
			fix: 'Split it into several diagrams, or merge detail into fewer elements'
		}));
	}

	const issues: DiagramIssue[] = [];
	const seen = new Set<string>();
	const groupIds = new Set(scene.groups.map((g) => g.id));
	const nodeIds = new Set(scene.nodes.map((n) => n.id));

	for (const { id } of [...scene.nodes, ...scene.groups, ...scene.edges]) {
		if (seen.has(id)) {
			issues.push({
				code: 'DUPLICATE_ID',
				id,
				message: `Id "${id}" is used more than once`,
				fix: 'Ids must be unique across nodes, groups and edges'
			});
		}
		seen.add(id);
	}

	for (const item of [...scene.nodes, ...scene.groups]) {
		if (item.parent && !groupIds.has(item.parent)) {
			issues.push({
				code: 'UNKNOWN_REF',
				id: item.id,
				message: `Parent "${item.parent}" is not a group`,
				fix: 'Add the group first, or remove the parent'
			});
		}
	}

	for (const edge of scene.edges) {
		for (const end of [edge.from, edge.to]) {
			if (!nodeIds.has(end)) {
				issues.push({
					code: 'UNKNOWN_REF',
					id: edge.id,
					message: `Edge endpoint "${end}" is not a node`,
					fix: 'Edges connect nodes only; add the node first or fix the id'
				});
			}
		}
	}

	const parentOf = new Map(scene.groups.map((g) => [g.id, g.parent]));
	for (const group of scene.groups) {
		const visited = new Set<string>();
		let current: string | undefined = group.id;

		while (current && !visited.has(current)) {
			visited.add(current);
			current = parentOf.get(current);
		}
		if (current) {
			issues.push({
				code: 'PARENT_CYCLE',
				id: group.id,
				message: `Group "${group.id}" is nested inside itself`,
				fix: 'Change a parent so groups form a tree'
			});
		}
	}

	return issues;
}
