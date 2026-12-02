<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';
	import type { Change } from '#lib/diagram/diff.js';
	import type { Box, DiagramNode, IconGlyph } from '#lib/diagram/schema.js';
	import {
		changeColors,
		fontFamily,
		iconHeight,
		metrics,
		paint,
		textBlock,
		tones
	} from '#lib/diagram/theme.js';

	let {
		node,
		box,
		glyph,
		change
	}: { node: DiagramNode; box: Box; glyph?: IconGlyph; change?: Change } = $props();

	const HALO = 5;

	const tween = Tween.of(() => box, { duration: 350, easing: cubicOut });
	const tone = $derived(tones[node.tone]);
	const text = $derived(textBlock(node.label, node.description));

	const w = $derived(tween.current.w);
	const h = $derived(tween.current.h);
	const cap = metrics.cylinderCap;

	const iconSpace = $derived(glyph ? iconHeight(node.icon) : 0);
	const contentTop = $derived(
		h / 2 - (text.height + iconSpace) / 2 + (node.shape === 'cylinder' ? cap / 2 : 0)
	);
	const textTop = $derived(contentTop + iconSpace + metrics.labelSize - 2);
</script>

<g transform="translate({tween.current.x} {tween.current.y})" filter="url(#node-shadow)">
	<g
		in:scale={{ duration: 300, start: 0.85, easing: cubicOut }}
		style:transform-box="fill-box"
		style:transform-origin="center"
	>
		{#if change}
			<rect
				x={-HALO}
				y={-HALO}
				width={w + 2 * HALO}
				height={h + 2 * HALO}
				rx={node.shape === 'pill' ? h / 2 + HALO : 14}
				fill="none"
				{...paint({ stroke: changeColors[change] })}
				stroke-width="2"
			/>
		{/if}
		{#if node.shape === 'pill'}
			<rect
				width={w}
				height={h}
				rx={h / 2}
				{...paint({ fill: tone.fill, stroke: tone.stroke })}
				stroke-width="1.25"
			/>
		{:else if node.shape === 'ellipse'}
			<ellipse
				cx={w / 2}
				cy={h / 2}
				rx={w / 2}
				ry={h / 2}
				{...paint({ fill: tone.fill, stroke: tone.stroke })}
				stroke-width="1.25"
			/>
		{:else if node.shape === 'diamond'}
			<polygon
				points="{w / 2},0 {w},{h / 2} {w / 2},{h} 0,{h / 2}"
				{...paint({ fill: tone.fill, stroke: tone.stroke })}
				stroke-width="1.25"
				stroke-linejoin="round"
			/>
		{:else if node.shape === 'cylinder'}
			<path
				d="M 0 {cap / 2} A {w / 2} {cap / 2} 0 0 1 {w} {cap / 2} V {h - cap / 2} A {w / 2} {cap /
					2} 0 0 1 0 {h - cap / 2} Z"
				{...paint({ fill: tone.fill, stroke: tone.stroke })}
				stroke-width="1.25"
			/>
			<path
				d="M 0 {cap / 2} A {w / 2} {cap / 2} 0 0 0 {w} {cap / 2}"
				fill="none"
				{...paint({ stroke: tone.stroke })}
				stroke-width="1.25"
			/>
		{:else if node.shape === 'note'}
			<path
				d="M 0 6 Q 0 0 6 0 H {w - 16} L {w} 16 V {h - 6} Q {w} {h} {w - 6} {h} H 6 Q 0 {h} 0 {h -
					6} Z"
				{...paint({ fill: tone.fill, stroke: tone.stroke })}
				stroke-width="1.25"
				stroke-linejoin="round"
			/>
			<path
				d="M {w - 16} 0 V 12 Q {w - 16} 16 {w - 12} 16 H {w}"
				fill="none"
				{...paint({ stroke: tone.stroke })}
				stroke-width="1.25"
			/>
		{:else}
			<rect
				width={w}
				height={h}
				rx="10"
				{...paint({ fill: tone.fill, stroke: tone.stroke })}
				stroke-width="1.25"
			/>
		{/if}

		{#if glyph}
			<svg
				x={w / 2 - metrics.iconSize / 2}
				y={contentTop}
				width={metrics.iconSize}
				height={metrics.iconSize}
				viewBox="0 0 {glyph.size} {glyph.size}"
				{...paint({ fill: tone.accent })}
			>
				{#each glyph.paths as path, i (i)}
					<path d={path.d} fill-rule={path.evenOdd ? 'evenodd' : undefined} />
				{/each}
			</svg>
		{/if}

		<text
			x={w / 2}
			y={textTop}
			text-anchor="middle"
			font-family={fontFamily}
			{...paint({ fill: tone.text })}
		>
			{#each text.labelLines as line, i (i)}
				<tspan
					x={w / 2}
					dy={i === 0 ? 0 : metrics.labelLineHeight}
					font-size={metrics.labelSize}
					font-weight="550"
				>
					{line}
				</tspan>
			{/each}
			{#each text.descLines as line, i (i)}
				<tspan
					x={w / 2}
					dy={i === 0 ? metrics.labelLineHeight + 2 : metrics.descLineHeight}
					font-size={metrics.descSize}
					fill-opacity="0.65"
				>
					{line}
				</tspan>
			{/each}
		</text>
	</g>
</g>
