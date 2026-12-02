<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import type { Change } from '#lib/diagram/diff.js';
	import type { DiagramEdge, Layout, Point } from '#lib/diagram/schema.js';
	import { interpolatePoints, roundedPath } from '#lib/diagram/geometry.js';
	import {
		changeColors,
		edgeColor,
		edgeHighlightColor,
		edgeLabelColor,
		edgeLabelFill,
		edgeLabelStroke,
		canvasColor,
		fontFamily,
		metrics,
		paint
	} from '#lib/diagram/theme.js';

	let {
		edge,
		route,
		interactive,
		change,
		highlighted,
		dimmed
	}: {
		edge: DiagramEdge;
		route: Layout['edges'][string];
		interactive: boolean;
		change?: Change;
		highlighted: boolean;
		dimmed: boolean;
	} = $props();

	const points = Tween.of(() => route.points, {
		duration: 350,
		easing: cubicOut,
		interpolate: interpolatePoints
	});
	const tweenPoint = (point: () => Point) => Tween.of(point, { duration: 350, easing: cubicOut });
	const labelPos = tweenPoint(() => route.labelPos ?? { x: 0, y: 0 });
	const startLabelPos = tweenPoint(() => route.startLabelPos ?? route.points[0]);
	const endLabelPos = tweenPoint(() => route.endLabelPos ?? route.points.at(-1)!);

	const endpointLabels = $derived(
		[
			{ role: 'start', text: edge.startLabel, pos: route.startLabelPos && startLabelPos.current },
			{ role: 'end', text: edge.endLabel, pos: route.endLabelPos && endLabelPos.current }
		].filter((label) => label.text && label.pos)
	);

	const labelWidth = $derived((edge.label?.length ?? 0) * metrics.edgeLabelCharWidth + 16);
	const labelHeight = metrics.edgeLabelSize + 10;

	const path = $derived(roundedPath(points.current));
	const accent = $derived(
		change ? changeColors[change] : highlighted ? edgeHighlightColor : undefined
	);
	const marker = $derived(
		change ? `url(#arrow-${change})` : highlighted ? 'url(#arrow-highlight)' : 'url(#arrow)'
	);
	const textColor = $derived(accent ?? edgeLabelColor);
</script>

<g in:fade={{ duration: 300, delay: 150 }} class="transition-opacity" opacity={dimmed ? 0.2 : 1}>
	<path
		d={path}
		fill="none"
		{...paint({ stroke: accent ?? edgeColor })}
		stroke-width={accent ? 2.25 : 1.5}
		stroke-dasharray={edge.style === 'dashed' ? '6 5' : undefined}
		stroke-linecap="round"
		marker-end={edge.arrow === 'none' ? undefined : marker}
		marker-start={edge.arrow === 'both' ? marker : undefined}
	/>
	{#if interactive}
		<!-- Wider than the visible line so it can be hovered, narrower than the layout's edge spacing. -->
		<path d={path} fill="none" stroke="transparent" stroke-width="12" pointer-events="stroke" />
	{/if}

	{#if edge.label && route.labelPos}
		<g transform="translate({labelPos.current.x} {labelPos.current.y})">
			<rect
				x={-labelWidth / 2}
				y={-labelHeight / 2}
				width={labelWidth}
				height={labelHeight}
				rx={labelHeight / 2}
				{...paint({ fill: edgeLabelFill, stroke: accent ?? edgeLabelStroke })}
			/>
			<text
				y="0.5"
				text-anchor="middle"
				dominant-baseline="middle"
				font-family={fontFamily}
				font-size={metrics.edgeLabelSize}
				font-weight="500"
				{...paint({ fill: textColor })}
			>
				{edge.label}
			</text>
		</g>
	{/if}

	{#each endpointLabels as label (label.role)}
		<text
			x={label.pos!.x}
			y={label.pos!.y + 0.5}
			text-anchor="middle"
			dominant-baseline="middle"
			font-family={fontFamily}
			font-size={metrics.edgeLabelSize}
			font-weight="500"
			{...paint({ fill: textColor, stroke: canvasColor })}
			stroke-width="4"
			stroke-linejoin="round"
			paint-order="stroke"
			transition:fade={{ duration: 200 }}
		>
			{label.text}
		</text>
	{/each}
</g>
