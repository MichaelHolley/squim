<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DiagramSnapshot } from '#lib/diagram/schema.js';
	import { metrics } from '#lib/diagram/theme.js';
	import { age } from '#lib/time.js';
	import DiagramSvg from './DiagramSvg.svelte';

	let { diagram }: { diagram: DiagramSnapshot } = $props();

	const { margin } = metrics;
	const viewBox = $derived(
		`${-margin / 2} ${-margin / 2} ${diagram.layout.width + margin} ${diagram.layout.height + margin}`
	);
	const counts = $derived(
		`${diagram.scene.nodes.length} nodes, ${diagram.scene.edges.length} edges`
	);
</script>

<a
	href={resolve('/(app)/[id=diagramId]', { id: diagram.id })}
	class="flex flex-col overflow-hidden rounded-sm bg-white shadow-[0_0_0_1px_#cbd5e1] outline-offset-4 transition-shadow hover:shadow-[0_0_0_1.5px_#60a5fa] focus-visible:outline-2 focus-visible:outline-blue-700"
>
	<div
		class="relative aspect-[4/3] bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]"
	>
		<DiagramSvg
			{diagram}
			{viewBox}
			preserveAspectRatio="xMidYMid meet"
			class="absolute inset-0 size-full p-4"
			aria-hidden="true"
		/>
	</div>
	<div class="flex items-baseline justify-between gap-4 border-t border-slate-300 px-4 py-3">
		<div class="min-w-0">
			<h2 class="truncate text-[15px] font-semibold text-slate-900">{diagram.title}</h2>
			<p class="truncate font-mono text-xs text-slate-500">{diagram.key}</p>
		</div>
		<dl class="shrink-0 text-right text-xs text-slate-500">
			<dt class="sr-only">Revision</dt>
			<dd class="font-mono text-slate-700">rev {diagram.n}</dd>
			<dt class="sr-only">Last changed</dt>
			<dd><time datetime={diagram.at}>{age(diagram.at)}</time></dd>
		</dl>
	</div>
	<p class="sr-only">{counts}</p>
</a>
