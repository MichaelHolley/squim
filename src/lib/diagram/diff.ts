import type { Scene } from './schema.ts';

export type Change = 'added' | 'changed';

type Kind = 'nodes' | 'groups' | 'edges';

export type SceneDiff = Record<Kind, Record<string, Change>> & {
	removed: { kind: 'node' | 'group' | 'edge'; id: string; name: string }[];
};

export const emptyScene: Pick<Scene, Kind> = { nodes: [], groups: [], edges: [] };

// Patches add and delete keys, so the same element can hold its fields in another order.
function sameFields(a: object, b: object): boolean {
	const left = Object.entries(a).filter(([, value]) => value !== undefined);
	const right = new Map(Object.entries(b).filter(([, value]) => value !== undefined));
	return left.length === right.size && left.every(([key, value]) => right.get(key) === value);
}

function changesOf<T extends { id: string }>(before: T[], after: T[]): Record<string, Change> {
	const earlier = new Map(before.map((element) => [element.id, element]));
	const changes: Record<string, Change> = {};
	for (const element of after) {
		const previous = earlier.get(element.id);
		if (!previous) changes[element.id] = 'added';
		else if (!sameFields(previous, element)) changes[element.id] = 'changed';
	}
	return changes;
}

/** Compares scenes rather than layouts, so an element the new layout merely moved counts as unchanged. */
export function diffScenes(before: Pick<Scene, Kind>, after: Pick<Scene, Kind>): SceneDiff {
	const kept = (list: { id: string }[]) => new Set(list.map((element) => element.id));
	const nodes = kept(after.nodes);
	const groups = kept(after.groups);
	const edges = kept(after.edges);
	const label = (id: string) => before.nodes.find((node) => node.id === id)?.label ?? id;

	return {
		nodes: changesOf(before.nodes, after.nodes),
		groups: changesOf(before.groups, after.groups),
		edges: changesOf(before.edges, after.edges),
		removed: [
			...before.nodes
				.filter((node) => !nodes.has(node.id))
				.map((node) => ({ kind: 'node' as const, id: node.id, name: node.label })),
			...before.groups
				.filter((group) => !groups.has(group.id))
				.map((group) => ({ kind: 'group' as const, id: group.id, name: group.label })),
			...before.edges
				.filter((edge) => !edges.has(edge.id))
				.map((edge) => ({
					kind: 'edge' as const,
					id: edge.id,
					name: `${label(edge.from)} → ${label(edge.to)}${edge.label ? ` (${edge.label})` : ''}`
				}))
		]
	};
}
