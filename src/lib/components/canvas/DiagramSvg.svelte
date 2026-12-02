<script lang="ts">
	import type { SVGAttributes } from 'svelte/elements';
	import type { DiagramGroup, DiagramSnapshot } from '#lib/diagram/schema.js';
	import type { SceneDiff } from '#lib/diagram/diff.js';
	import {
		changeColors,
		edgeColor,
		edgeHighlightColor,
		paint,
		shadowColor,
		type Color
	} from '#lib/diagram/theme.js';
	import EdgePath from './EdgePath.svelte';
	import GroupFrame from './GroupFrame.svelte';
	import NodeShape from './NodeShape.svelte';

	type HoverTarget = { node: string } | { edge: string };

	let {
		diagram,
		element = $bindable(),
		interactive = false,
		diff,
		...rest
	}: {
		diagram: DiagramSnapshot;
		element?: SVGSVGElement;
		interactive?: boolean;
		diff?: SceneDiff;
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

	let hovered = $state.raw<HoverTarget | null>(null);

	const highlighted = $derived.by(() => {
		const target = hovered;
		if (!target) return [];

		return edges
			.filter((e) =>
				'edge' in target ? e.id === target.edge : [e.from, e.to].includes(target.node)
			)
			.map((e) => e.id);
	});

	const hoverable = (target: HoverTarget) =>
		interactive
			? {
					onpointerenter: () => (hovered = target),
					// A held button means a pan, which keeps the highlight so a long edge can be followed.
					onpointerleave: (event: PointerEvent) => !event.buttons && (hovered = null)
				}
			: {};
</script>

<svg
	bind:this={element}
	xmlns="http://www.w3.org/2000/svg"
	role="img"
	aria-label={diagram.title}
	{...rest}
>
	<defs>
		{#snippet arrow(id: string, color: Color)}
			<marker
				{id}
				viewBox="0 0 10 10"
				refX="8.5"
				refY="5"
				markerUnits="userSpaceOnUse"
				markerWidth="10.5"
				markerHeight="10.5"
				orient="auto-start-reverse"
			>
				<path d="M 1 1.5 L 9 5 L 1 8.5 Q 2.5 5 1 1.5 Z" {...paint({ fill: color })} />
			</marker>
		{/snippet}
		{@render arrow('arrow', edgeColor)}
		{#if interactive}
			{@render arrow('arrow-highlight', edgeHighlightColor)}
		{/if}
		{#if diff}
			{#each Object.entries(changeColors) as [change, color] (change)}
				{@render arrow(`arrow-${change}`, color)}
			{/each}
		{/if}
		<filter id="node-shadow" x="-20%" y="-20%" width="140%" height="160%">
			<feDropShadow
				dx="0"
				dy="1"
				stdDeviation="1"
				flood-opacity="0.06"
				{...paint({ 'flood-color': shadowColor })}
			/>
			<feDropShadow
				dx="0"
				dy="4"
				stdDeviation="6"
				flood-opacity="0.06"
				{...paint({ 'flood-color': shadowColor })}
			/>
		</filter>
	</defs>

	{#each groups as group (group.id)}
		<GroupFrame {group} box={diagram.layout.groups[group.id]} change={diff?.groups[group.id]} />
	{/each}
	{#each edges as edge (edge.id)}
		<g role="presentation" {...hoverable({ edge: edge.id })}>
			<EdgePath
				{edge}
				route={diagram.layout.edges[edge.id]}
				{interactive}
				change={diff?.edges[edge.id]}
				highlighted={highlighted.includes(edge.id)}
				dimmed={highlighted.length > 0 && !highlighted.includes(edge.id)}
			/>
		</g>
	{/each}
	{#each nodes as node (node.id)}
		<g role="presentation" {...hoverable({ node: node.id })}>
			<NodeShape
				{node}
				box={diagram.layout.nodes[node.id]}
				glyph={node.icon ? diagram.icons[node.icon] : undefined}
				change={diff?.nodes[node.id]}
			/>
		</g>
	{/each}
</svg>
