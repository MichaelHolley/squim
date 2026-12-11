<script lang="ts">
	import type { DiagramSummary } from '#lib/diagram/schema.js';
	import { metrics } from '#lib/diagram/theme.js';
	import ArtifactSheet from '#lib/components/common/ArtifactSheet.svelte';
	import DiagramSvg from './DiagramSvg.svelte';

	let { diagram }: { diagram: DiagramSummary } = $props();

	const { margin } = metrics;
	const viewBox = $derived(
		`${-margin / 2} ${-margin / 2} ${diagram.layout.width + margin} ${diagram.layout.height + margin}`
	);
</script>

<ArtifactSheet artifact={diagram}>
	<div
		class="size-full bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:16px_16px]"
	>
		<DiagramSvg
			{diagram}
			{viewBox}
			preserveAspectRatio="xMidYMid meet"
			class="absolute inset-0 size-full p-4"
			aria-hidden="true"
		/>
	</div>
	<p class="sr-only">
		Diagram, {diagram.scene.nodes.length} nodes, {diagram.scene.edges.length} edges
	</p>
</ArtifactSheet>
