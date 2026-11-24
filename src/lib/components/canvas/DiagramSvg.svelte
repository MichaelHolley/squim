<script lang="ts">
	import type { SVGAttributes } from 'svelte/elements';
	import type { DiagramGroup, DiagramSnapshot } from '#lib/diagram/schema.js';
	import { edgeColor } from '#lib/diagram/theme.js';
	import EdgePath from './EdgePath.svelte';
	import GroupFrame from './GroupFrame.svelte';
	import NodeShape from './NodeShape.svelte';

	let {
		diagram,
		element = $bindable(),
		...rest
	}: {
		diagram: DiagramSnapshot;
		element?: SVGSVGElement;
	} & SVGAttributes<SVGSVGElement> = $props();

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

<svg
	bind:this={element}
	xmlns="http://www.w3.org/2000/svg"
	role="img"
	aria-label={diagram.title}
	{...rest}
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
		<NodeShape
			{node}
			box={diagram.layout.nodes[node.id]}
			glyph={node.icon ? diagram.icons[node.icon] : undefined}
		/>
	{/each}
</svg>
