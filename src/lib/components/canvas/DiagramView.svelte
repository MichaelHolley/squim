<script lang="ts">
	import type { DiagramView } from '#lib/diagram/schema.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getRevision } from '#lib/diagram.remote.js';
	import { diffScenes, emptyScene } from '#lib/diagram/diff.js';
	import Canvas, { presentingControls } from './Canvas.svelte';
	import RevisionBar from './RevisionBar.svelte';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import Button from '#lib/components/common/Button.svelte';

	let { diagram: latest }: { diagram: DiagramView | null } = $props();

	let presenting = $state(false);
	let pinned = $state<number | null>(null);
	let showChanges = $state(false);

	const diagram = $derived(
		latest && pinned !== null
			? { ...latest, ...(await getRevision({ id: latest.id, n: pinned })) }
			: latest
	);

	const diff = $derived(
		diagram && showChanges
			? diffScenes(
					diagram.n > 1
						? (await getRevision({ id: diagram.id, n: diagram.n - 1 })).scene
						: emptyScene,
					diagram.scene
				)
			: undefined
	);

	function step(n: number) {
		pinned = latest && n < latest.n ? n : null;
	}
</script>

<svelte:head>
	<title>{diagram ? `${diagram.title} · squim` : 'squim'}</title>
</svelte:head>

<main
	class="relative h-dvh w-full overflow-hidden bg-canvas bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:20px_20px]"
>
	{#if diagram}
		<div class="pointer-events-none absolute top-5 left-6 z-10 flex items-center gap-3">
			{#if !presenting && page.data.user}
				<Button variant="outline" href={resolve('/(app)')} class="pointer-events-auto">
					<ArrowLeft aria-hidden="true" class="size-4" />
					All diagrams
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
		{#if latest && diagram.canEdit}
			<RevisionBar
				{diagram}
				latest={latest.n}
				{diff}
				bind:showChanges
				onstep={step}
				class={[presenting && presentingControls]}
			/>
		{/if}
	{:else}
		<div class="grid size-full place-content-center justify-items-center gap-4">
			<p class="text-sm text-ink-muted">This diagram doesn't exist or was deleted.</p>
			{#if page.data.user}
				<Button variant="outline" href={resolve('/(app)')}>
					<ArrowLeft aria-hidden="true" class="size-4" />
					All diagrams
				</Button>
			{/if}
		</div>
	{/if}
</main>
