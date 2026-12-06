import type { DiagramEdge, DiagramGroup, DiagramNode, Revision } from '#lib/diagram/schema.js';
import type { ArtifactRecord } from '#lib/server/artifact/access.js';

function describeNode(node: DiagramNode) {
	const style = [
		node.shape !== 'rect' && node.shape,
		node.tone !== 'neutral' && node.tone,
		node.icon && `icon ${node.icon}`
	]
		.filter(Boolean)
		.join(', ');
	const description = node.description ? ` — ${node.description}` : '';

	return `${node.id}: "${node.label}"${style ? ` [${style}]` : ''}${description}`;
}

function describeEdge(edge: DiagramEdge) {
	const label = edge.label ? ` "${edge.label}"` : '';
	const style = [
		edge.startLabel && `start "${edge.startLabel}"`,
		edge.endLabel && `end "${edge.endLabel}"`,
		edge.style !== 'solid' && edge.style,
		edge.arrow !== 'end' && `arrow ${edge.arrow}`,
		edge.reverseLayout && 'reverse layout'
	]
		.filter(Boolean)
		.join(', ');

	return `${edge.id}: ${edge.from} -> ${edge.to}${label}${style ? ` [${style}]` : ''}`;
}

export function toOutline(
	target: ArtifactRecord,
	revision: Revision,
	sharedBy: string | null = null
): string {
	const { scene } = revision;
	// The name is quoted so a crafted owner name can't pass for more header fields or lines.
	const owner = sharedBy === null ? '' : ` · owner: ${JSON.stringify(sharedBy)} (shared with you)`;
	const lines = [
		`# ${scene.title}`,
		`id: ${target.id} · key: ${target.key}${owner} · revision: ${revision.n} · direction: ${scene.direction} · saved: ${revision.at}`,
		''
	];

	const writeChildren = (parent: string | undefined, depth: number) => {
		const indent = '  '.repeat(depth);

		for (const group of scene.groups.filter((g: DiagramGroup) => g.parent === parent)) {
			lines.push(
				`${indent}group ${group.id}: "${group.label}"${group.tone !== 'neutral' ? ` [${group.tone}]` : ''}`
			);
			writeChildren(group.id, depth + 1);
		}
		for (const node of scene.nodes.filter((n) => n.parent === parent)) {
			lines.push(`${indent}${describeNode(node)}`);
		}
	};

	lines.push('## Elements');
	writeChildren(undefined, 0);

	if (scene.edges.length) {
		lines.push('', '## Edges', ...scene.edges.map(describeEdge));
	}

	return lines.join('\n');
}
