<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import type { Change } from '#lib/diagram/diff.js';
	import type { Box, DiagramGroup } from '#lib/diagram/schema.js';
	import { changeColors, fontFamily, metrics, paint, tones } from '#lib/diagram/theme.js';

	let { group, box, change }: { group: DiagramGroup; box: Box; change?: Change } = $props();

	const tween = Tween.of(() => box, { duration: 350, easing: cubicOut });
	const tone = $derived(tones[group.tone]);
</script>

<g transform="translate({tween.current.x} {tween.current.y})" in:fade={{ duration: 300 }}>
	<rect
		width={tween.current.w}
		height={tween.current.h}
		rx="16"
		{...paint({ fill: tone.fill, stroke: change ? changeColors[change] : tone.stroke })}
		fill-opacity={group.tone === 'neutral' ? 0.55 : 0.6}
		stroke-opacity={change ? 1 : 0.8}
		stroke-width={change ? 2.5 : 1}
		stroke-dasharray={group.tone === 'neutral' && !change ? '5 4' : undefined}
	/>
	<text
		x={metrics.groupPad}
		y={metrics.groupTitleHeight / 2 + 10}
		font-family={fontFamily}
		font-size="11.5"
		font-weight="650"
		letter-spacing="0.06em"
		{...paint({ fill: tone.accent })}
	>
		{group.label.toUpperCase()}
	</text>
</g>
