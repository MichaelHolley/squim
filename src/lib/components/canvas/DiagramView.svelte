<script lang="ts">
	import type { DiagramView } from '#lib/diagram/schema.js';
	import { resolve } from '$app/paths';
	import Canvas from './Canvas.svelte';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import Button from '#lib/components/common/Button.svelte';

	let { diagram }: { diagram: DiagramView | null } = $props();

	let presenting = $state(false);
</script>

<svelte:head>
	<title>{diagram ? `${diagram.title} · squim` : 'squim'}</title>
</svelte:head>

<main
	class="relative h-dvh w-full overflow-hidden bg-slate-50 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:20px_20px]"
>
	{#if diagram}
		<div class="pointer-events-none absolute top-5 left-6 z-10 flex items-center gap-3">
			{#if !presenting}
				<Button variant="outline" href={resolve('/(app)')} class="pointer-events-auto">
					<ArrowLeft aria-hidden="true" class="size-4" />
					All diagrams
				</Button>
			{/if}
			<h1 class="text-base font-semibold text-slate-800">{diagram.title}</h1>
			{#if !presenting}
				<span class="font-mono text-xs text-slate-400">
					{diagram.key} · rev {diagram.n}{diagram.public ? ' · public' : ''}
				</span>
			{/if}
		</div>
		{#key diagram.id}
			<Canvas {diagram} bind:presenting />
		{/key}
	{:else}
		<div class="grid size-full place-content-center justify-items-center gap-4">
			<p class="text-sm text-slate-500">This diagram doesn't exist or was deleted.</p>
			<Button variant="outline" href={resolve('/(app)')}>
				<ArrowLeft aria-hidden="true" class="size-4" />
				All diagrams
			</Button>
		</div>
	{/if}
</main>
