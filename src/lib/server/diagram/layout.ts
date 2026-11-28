import ELK, { type ElkExtendedEdge, type ElkLabel, type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type { Layout, Point, Scene } from '#lib/diagram/schema.js';
import { iconHeight, metrics, shapeInset, textBlock } from '#lib/diagram/theme.js';

const elk = new ELK();

function nodeSize(node: Scene['nodes'][number]) {
	const text = textBlock(node.label, node.description);
	const inset = shapeInset(node.shape);
	const extraHeight = node.shape === 'cylinder' ? 2 * metrics.cylinderCap : 0;

	return {
		width: Math.round(Math.max(metrics.minNodeWidth, text.width * inset + 2 * metrics.padX)),
		height: Math.round(
			(text.height + iconHeight(node.icon)) * inset + 2 * metrics.padY + extraHeight
		)
	};
}

/** ELK places labels beside the edge; we draw them as pills sitting on the line instead. */
function nearestOnPath(points: Point[], target: Point): Point {
	let best = points[0];
	let bestDistance = Infinity;

	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1];
		const b = points[i];
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const lengthSq = dx * dx + dy * dy || 1;
		const t = Math.max(0, Math.min(1, ((target.x - a.x) * dx + (target.y - a.y) * dy) / lengthSq));
		const candidate = { x: a.x + t * dx, y: a.y + t * dy };
		const distance = Math.hypot(candidate.x - target.x, candidate.y - target.y);

		if (distance < bestDistance) {
			best = candidate;
			bestDistance = distance;
		}
	}

	return best;
}

function endpointLabel(
	edgeId: string,
	role: 'start' | 'end',
	text: string,
	flipped: boolean
): ElkLabel {
	const atElkTarget = (role === 'end') !== flipped;

	return {
		id: `${edgeId}:${role}`,
		text,
		width: text.length * metrics.edgeLabelCharWidth + 4,
		height: metrics.edgeLabelSize + 4,
		layoutOptions: { 'elk.edgeLabels.placement': atElkTarget ? 'HEAD' : 'TAIL' }
	};
}

type LayoutEdge = { id: string; from: string; to: string };

/**
 * Ids of edges ELK should lay out from "to" to "from": those with reverseLayout, then any that
 * still close a cycle (found depth-first in declaration order). Cycles count between sibling
 * groups too, as ELK only lets edges enter a group on its upstream side and leave on its
 * downstream side. ELK routes cycle-closing edges around every enclosing group; reversing them
 * keeps them short.
 */
function findFlippedEdges(scene: Scene): Set<string> {
	const groupIds = new Set(scene.groups.map((group) => group.id));
	const parentOf = new Map(
		[...scene.groups, ...scene.nodes].map((item) => [
			item.id,
			item.parent && groupIds.has(item.parent) ? item.parent : undefined
		])
	);
	const ancestry = (id: string) => {
		const chain = [id];
		for (let parent = parentOf.get(id); parent; parent = parentOf.get(parent)) {
			chain.unshift(parent);
		}
		return chain;
	};

	const betweenSiblings = scene.edges.flatMap((edge): LayoutEdge[] => {
		const [from, to] = edge.reverseLayout ? [edge.to, edge.from] : [edge.from, edge.to];
		const fromChain = ancestry(from);
		const toChain = ancestry(to);
		const split = fromChain.findIndex((id, i) => id !== toChain[i]);
		return split === -1 ? [] : [{ id: edge.id, from: fromChain[split], to: toChain[split] }];
	});

	const outgoing = new Map<string, LayoutEdge[]>();
	for (const edge of betweenSiblings) {
		outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]);
	}

	const backEdges = new Set<string>();
	const onPath = new Set<string>();
	const visited = new Set<string>();

	const visit = (nodeId: string) => {
		visited.add(nodeId);
		onPath.add(nodeId);

		for (const edge of outgoing.get(nodeId) ?? []) {
			if (onPath.has(edge.to)) backEdges.add(edge.id);
			else if (!visited.has(edge.to)) visit(edge.to);
		}

		onPath.delete(nodeId);
	};

	for (const node of scene.nodes) {
		for (const id of ancestry(node.id)) {
			if (!visited.has(id)) visit(id);
		}
	}

	return new Set(
		scene.edges
			.filter((edge) => Boolean(edge.reverseLayout) !== backEdges.has(edge.id))
			.map((edge) => edge.id)
	);
}

export async function layoutScene(scene: Scene): Promise<Layout> {
	const elkNodes = new Map<string, ElkNode>();
	const root: ElkNode = {
		id: '__root',
		layoutOptions: {
			'elk.algorithm': 'layered',
			'elk.direction': scene.direction,
			'elk.edgeRouting': 'ORTHOGONAL',
			'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
			'elk.layered.spacing.nodeNodeBetweenLayers': '72',
			'elk.spacing.nodeNode': '40',
			'elk.spacing.edgeNode': '24',
			'elk.spacing.edgeEdge': '16',
			'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
			'elk.edgeLabels.placement': 'CENTER',
			'elk.json.shapeCoords': 'ROOT',
			'elk.json.edgeCoords': 'ROOT'
		},
		children: [],
		edges: []
	};

	for (const group of scene.groups) {
		elkNodes.set(group.id, {
			id: group.id,
			children: [],
			layoutOptions: {
				'elk.padding': `[top=${metrics.groupTitleHeight + metrics.groupPad},left=${metrics.groupPad},bottom=${metrics.groupPad},right=${metrics.groupPad}]`,
				'elk.nodeSize.constraints': 'MINIMUM_SIZE',
				'elk.nodeSize.minimum': `(${group.label.length * metrics.labelCharWidth + 4 * metrics.groupPad}, 80)`
			}
		});
	}
	for (const node of scene.nodes) {
		elkNodes.set(node.id, {
			id: node.id,
			...nodeSize(node),
			layoutOptions: { 'elk.alignment': 'CENTER' }
		});
	}

	for (const item of [...scene.groups, ...scene.nodes]) {
		const container = (item.parent && elkNodes.get(item.parent)) || root;
		container.children!.push(elkNodes.get(item.id)!);
	}

	const flippedEdges = findFlippedEdges(scene);
	root.edges = scene.edges.map((edge): ElkExtendedEdge => {
		const flipped = flippedEdges.has(edge.id);
		const labels: ElkLabel[] = [];

		if (edge.label) {
			labels.push({
				id: `${edge.id}:center`,
				text: edge.label,
				width: edge.label.length * metrics.edgeLabelCharWidth + 16,
				height: metrics.edgeLabelSize + 10
			});
		}
		if (edge.startLabel) labels.push(endpointLabel(edge.id, 'start', edge.startLabel, flipped));
		if (edge.endLabel) labels.push(endpointLabel(edge.id, 'end', edge.endLabel, flipped));

		return {
			id: edge.id,
			sources: [flipped ? edge.to : edge.from],
			targets: [flipped ? edge.from : edge.to],
			labels
		};
	});

	const result = await elk.layout(root);
	const layout: Layout = {
		width: result.width ?? 0,
		height: result.height ?? 0,
		nodes: {},
		groups: {},
		edges: {}
	};

	const groupIds = new Set(scene.groups.map((g) => g.id));
	const visit = (n: ElkNode) => {
		for (const child of n.children ?? []) {
			const box = { x: child.x ?? 0, y: child.y ?? 0, w: child.width ?? 0, h: child.height ?? 0 };
			if (groupIds.has(child.id)) {
				layout.groups[child.id] = box;
			} else {
				layout.nodes[child.id] = box;
			}
			visit(child);
		}
		for (const edge of (n.edges ?? []) as ElkExtendedEdge[]) {
			const section = edge.sections?.[0];
			if (!section) continue;

			const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
			if (flippedEdges.has(edge.id)) points.reverse();

			const labelCenter = (role: 'center' | 'start' | 'end') => {
				const label = edge.labels?.find((l) => l.id === `${edge.id}:${role}`);
				return label
					? {
							x: (label.x ?? 0) + (label.width ?? 0) / 2,
							y: (label.y ?? 0) + (label.height ?? 0) / 2
						}
					: undefined;
			};
			const center = labelCenter('center');

			layout.edges[edge.id] = {
				points,
				labelPos: center && nearestOnPath(points, center),
				startLabelPos: labelCenter('start'),
				endLabelPos: labelCenter('end')
			};
		}
	};
	visit(result);

	return layout;
}
