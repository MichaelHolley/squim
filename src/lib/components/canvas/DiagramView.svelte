<script lang="ts">
	import type { DiagramView } from '#lib/diagram/schema.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getDiagramRevision } from '#lib/artifact.remote.js';
	import { diffScenes, emptyScene } from '#lib/diagram/diff.js';
	import Canvas, { presentingControls } from './Canvas.svelte';
	import DiffLegend from './DiffLegend.svelte';
	import RevisionBar from '#lib/components/common/RevisionBar.svelte';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import Button from '#lib/components/common/Button.svelte';

	let { diagram: latest }: { diagram: DiagramView } = $props();

	let presenting = $state(false);
	let pinned = $state<number | null>(null);
	let showChanges = $state(false);

	const diagram = $derived(
		pinned !== null
			? { ...latest, ...(await getDiagramRevision({ id: latest.id, n: pinned })) }
			: latest
	);

	const diff = $derived(
		showChanges
			? diffScenes(
					diagram.n > 1
						? (await getDiagramRevision({ id: diagram.id, n: diagram.n - 1 })).scene
						: emptyScene,
					diagram.scene
				)
			: undefined
	);

	function step(n: number) {
		pinned = n < latest.n ? n : null;
	}
</script>

<svelte:head>
	<title>{diagram.title} · squim</title>
</svelte:head>

<main
	class="relative h-dvh w-full overflow-hidden bg-canvas bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:20px_20px]"
>
	<div class="pointer-events-none absolute top-5 left-6 z-10 flex items-center gap-3">
		{#if !presenting && page.data.user}
			<Button variant="outline" href={resolve('/(app)')} class="pointer-events-auto">
				<ArrowLeft aria-hidden="true" class="size-4" />
				All artifacts
			</Button>
		{/if}
		<h1 class="text-base font-semibold text-ink">{diagram.title}</h1>
		{#if !presenting}
			<span class="font-mono text-xs text-ink-faint">
				{diagram.key} · rev {diagram.n}{diagram.public ? ' · public' : ''}
			</span>
		{/if}
	</div>
	{#key diagram.id}
		<Canvas {diagram} {diff} bind:presenting />
	{/key}
	{#if diagram.canEdit}
		<RevisionBar
			revision={diagram}
			latest={latest.n}
			onstep={step}
			class={[presenting && presentingControls]}
		>
			{#snippet aside()}
				{#if diff}<DiffLegend {diff} />{/if}
			{/snippet}
			<label class="flex items-center gap-2 pr-2 whitespace-nowrap text-ink-soft select-none">
				<input type="checkbox" bind:checked={showChanges} class="size-4" />
				Highlight changes
			</label>
		</RevisionBar>
	{/if}
</main>
