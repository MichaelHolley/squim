<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import type { DiagramEdge, Layout } from '#lib/diagram/schema.js';
	import { interpolatePoints, roundedPath } from '#lib/diagram/geometry.js';
	import { edgeColor, edgeLabelColor, fontFamily, metrics } from '#lib/diagram/theme.js';

	let { edge, route }: { edge: DiagramEdge; route: Layout['edges'][string] } = $props();

	const points = Tween.of(() => route.points, {
		duration: 350,
		easing: cubicOut,
		interpolate: interpolatePoints
	});
	const labelPos = Tween.of(() => route.labelPos ?? { x: 0, y: 0 }, {
		duration: 350,
		easing: cubicOut
	});

	const labelWidth = $derived((edge.label?.length ?? 0) * metrics.edgeLabelCharWidth + 16);
	const labelHeight = metrics.edgeLabelSize + 10;
</script>

<g in:fade={{ duration: 300, delay: 150 }}>
	<path
		d={roundedPath(points.current)}
		fill="none"
		stroke={edgeColor}
		stroke-width="1.5"
		stroke-dasharray={edge.style === 'dashed' ? '6 5' : undefined}
		stroke-linecap="round"
		marker-end={edge.arrow === 'end' || edge.arrow === 'both' ? 'url(#arrow)' : undefined}
		marker-start={edge.arrow === 'start' || edge.arrow === 'both' ? 'url(#arrow)' : undefined}
	/>

	{#if edge.label && route.labelPos}
		<g transform="translate({labelPos.current.x} {labelPos.current.y})">
			<rect
				x={-labelWidth / 2}
				y={-labelHeight / 2}
				width={labelWidth}
				height={labelHeight}
				rx={labelHeight / 2}
				fill="#ffffff"
				stroke="#e2e8f0"
			/>
			<text
				y="0.5"
				text-anchor="middle"
				dominant-baseline="middle"
				font-family={fontFamily}
				font-size={metrics.edgeLabelSize}
				font-weight="500"
				fill={edgeLabelColor}
			>
				{edge.label}
			</text>
		</g>
	{/if}
</g>
