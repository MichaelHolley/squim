<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DiagramSummary } from '#lib/diagram/schema.js';
	import { metrics } from '#lib/diagram/theme.js';
	import { age } from '#lib/time.js';
	import DiagramSvg from './DiagramSvg.svelte';

	let { diagram }: { diagram: DiagramSummary } = $props();

	const { margin } = metrics;
	const viewBox = $derived(
		`${-margin / 2} ${-margin / 2} ${diagram.layout.width + margin} ${diagram.layout.height + margin}`
	);
	const counts = $derived(
		`${diagram.scene.nodes.length} nodes, ${diagram.scene.edges.length} edges`
	);
</script>

<a
	href={resolve('/(app)/[id=artifactId]', { id: diagram.id })}
	class="flex flex-col overflow-hidden rounded-sm bg-surface shadow-[0_0_0_1px_var(--color-line-strong)] outline-offset-4 transition-shadow hover:shadow-[0_0_0_1.5px_var(--color-accent-line-strong)] focus-visible:outline-2 focus-visible:outline-accent"
>
	<div
		class="relative aspect-[4/3] bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:16px_16px]"
	>
		<DiagramSvg
			{diagram}
			{viewBox}
			preserveAspectRatio="xMidYMid meet"
			class="absolute inset-0 size-full p-4"
			aria-hidden="true"
		/>
	</div>
	<div class="flex items-baseline justify-between gap-4 border-t border-line-strong px-4 py-3">
		<div class="min-w-0">
			<h2 class="truncate text-[15px] font-semibold text-ink">{diagram.title}</h2>
			<p class="truncate text-xs text-ink-muted">
				<span class="font-mono">{diagram.key}</span>
				{#if diagram.sharedBy}· shared by {diagram.sharedBy}{/if}
			</p>
		</div>
		<dl class="shrink-0 text-right text-xs text-ink-muted">
			<dt class="sr-only">Revision</dt>
			<dd class="font-mono text-ink-soft">rev {diagram.n}</dd>
			<dt class="sr-only">Last changed</dt>
			<dd><time datetime={diagram.at}>{age(diagram.at)}</time></dd>
		</dl>
	</div>
	<p class="sr-only">{counts}</p>
</a>
