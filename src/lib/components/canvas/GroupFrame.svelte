<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import type { Box, DiagramGroup } from '#lib/diagram/schema.js';
	import { fontFamily, metrics, tones } from '#lib/diagram/theme.js';

	let { group, box }: { group: DiagramGroup; box: Box } = $props();

	const tween = Tween.of(() => box, { duration: 350, easing: cubicOut });
	const tone = $derived(tones[group.tone]);
</script>

<g transform="translate({tween.current.x} {tween.current.y})" in:fade={{ duration: 300 }}>
	<rect
		width={tween.current.w}
		height={tween.current.h}
		rx="16"
		fill={tone.fill}
		fill-opacity={group.tone === 'neutral' ? 0.55 : 0.6}
		stroke={tone.stroke}
		stroke-opacity="0.8"
		stroke-dasharray={group.tone === 'neutral' ? '5 4' : undefined}
	/>
	<circle
		cx={metrics.groupPad + 3}
		cy={metrics.groupTitleHeight / 2 + 6}
		r="3.5"
		fill={tone.accent}
	/>
	<text
		x={metrics.groupPad + 14}
		y={metrics.groupTitleHeight / 2 + 10}
		font-family={fontFamily}
		font-size="11.5"
		font-weight="650"
		letter-spacing="0.06em"
		fill={tone.accent}
	>
		{group.label.toUpperCase()}
	</text>
</g>
