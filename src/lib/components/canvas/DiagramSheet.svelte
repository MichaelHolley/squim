<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DiagramSummary } from '#lib/server/diagram/store.js';
	import { metrics } from '#lib/diagram/theme.js';
	import DiagramSvg from './DiagramSvg.svelte';

	let { diagram, featured = false }: { diagram: DiagramSummary; featured?: boolean } = $props();

	const { margin } = metrics;
	const viewBox = $derived(
		`${-margin / 2} ${-margin / 2} ${diagram.layout.width + margin} ${diagram.layout.height + margin}`
	);
	const counts = $derived(
		`${diagram.scene.nodes.length} nodes, ${diagram.scene.edges.length} edges`
	);

	const units = [
		['day', 86_400_000],
		['hour', 3_600_000],
		['minute', 60_000]
	] as const;
	const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

	function age(iso: string) {
		const elapsed = Date.parse(iso) - Date.now();
		for (const [unit, ms] of units) {
			if (Math.abs(elapsed) >= ms) return relative.format(Math.round(elapsed / ms), unit);
		}
		return 'just now';
	}
</script>

<a
	href={resolve('/(app)/[id]', { id: diagram.id })}
	class="group flex flex-col overflow-hidden rounded-sm bg-white shadow-[0_0_0_1px_#cbd5e1] outline-offset-4 transition-shadow hover:shadow-[0_0_0_1.5px_#0f172a] focus-visible:outline-2 focus-visible:outline-blue-700 {featured
		? 'sm:col-span-2'
		: ''}"
>
	<div
		class="grid place-items-center bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px] p-4 {featured
			? 'aspect-[16/9]'
			: 'aspect-[4/3]'}"
	>
		<DiagramSvg
			{diagram}
			{viewBox}
			preserveAspectRatio="xMidYMid meet"
			class="size-full"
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
