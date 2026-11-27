<script lang="ts">
	import type { DiagramSnapshot } from '#lib/diagram/schema.js';
	import { resolve } from '$app/paths';
	import Canvas from './Canvas.svelte';

	let { diagram }: { diagram: DiagramSnapshot | null } = $props();
</script>

<svelte:head>
	<title>{diagram ? `${diagram.title} · squim` : 'squim'}</title>
</svelte:head>

<main
	class="relative h-dvh w-full overflow-hidden bg-slate-50 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:20px_20px]"
>
	{#if diagram}
		<div class="pointer-events-none absolute top-5 left-6 z-10 flex items-baseline gap-3">
			<a
				href={resolve('/(app)')}
				class="pointer-events-auto text-sm text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
			>
				All diagrams
			</a>
			<h1 class="text-base font-semibold text-slate-800">{diagram.title}</h1>
			<span class="font-mono text-xs text-slate-400">{diagram.key} · rev {diagram.n}</span>
		</div>
		{#key diagram.id}
			<Canvas {diagram} />
		{/key}
	{:else}
		<div class="grid size-full place-items-center">
			<p class="animate-pulse text-sm text-slate-400">Waiting for an agent to draw…</p>
		</div>
	{/if}
</main>
