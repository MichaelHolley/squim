<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import type { DiagramGroup, DiagramSnapshot } from '#lib/diagram/schema.js';
	import { edgeColor, metrics } from '#lib/diagram/theme.js';
	import EdgePath from './EdgePath.svelte';
	import GroupFrame from './GroupFrame.svelte';
	import NodeShape from './NodeShape.svelte';

	let { diagram }: { diagram: DiagramSnapshot } = $props();

	const MAX_ZOOM = 1.4;

	let clientWidth = $state(0);
	let clientHeight = $state(0);

	const viewBox = Tween.of(
		() => {
			const { width, height } = diagram.layout;
			const contentW = width + 2 * metrics.margin;
			const contentH = height + 2 * metrics.margin;
			const w = Math.max(contentW, clientWidth / MAX_ZOOM);
			const h = Math.max(contentH, clientHeight / MAX_ZOOM);

			return { x: (width - w) / 2, y: (height - h) / 2, w, h };
		},
		{ duration: 450, easing: cubicOut }
	);

	const groupDepth = (group: DiagramGroup): number => {
		const parent = diagram.scene.groups.find((g) => g.id === group.parent);
		return parent ? groupDepth(parent) + 1 : 0;
	};

	const groups = $derived(
		diagram.scene.groups
			.filter((g) => diagram.layout.groups[g.id])
			.toSorted((a, b) => groupDepth(a) - groupDepth(b))
	);
	const edges = $derived(diagram.scene.edges.filter((e) => diagram.layout.edges[e.id]));
	const nodes = $derived(diagram.scene.nodes.filter((n) => diagram.layout.nodes[n.id]));
</script>

<div class="size-full" bind:clientWidth bind:clientHeight>
	<svg
		class="size-full"
		viewBox="{viewBox.current.x} {viewBox.current.y} {viewBox.current.w} {viewBox.current.h}"
		role="img"
		aria-label={diagram.title}
	>
		<defs>
			<marker
				id="arrow"
				viewBox="0 0 10 10"
				refX="8.5"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M 1 1.5 L 9 5 L 1 8.5 Q 2.5 5 1 1.5 Z" fill={edgeColor} />
			</marker>
			<filter id="node-shadow" x="-20%" y="-20%" width="140%" height="160%">
				<feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#0f172a" flood-opacity="0.06" />
				<feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0f172a" flood-opacity="0.06" />
			</filter>
		</defs>

		{#each groups as group (group.id)}
			<GroupFrame {group} box={diagram.layout.groups[group.id]} />
		{/each}
		{#each edges as edge (edge.id)}
			<EdgePath {edge} route={diagram.layout.edges[edge.id]} />
		{/each}
		{#each nodes as node (node.id)}
			<NodeShape {node} box={diagram.layout.nodes[node.id]} />
		{/each}
	</svg>
</div>
