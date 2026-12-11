<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { watchArtifact } from '#lib/artifact.remote.js';
	import DiagramView from '#lib/components/canvas/DiagramView.svelte';
	import MarkdownView from '#lib/components/markdown/MarkdownView.svelte';
	import Button from '#lib/components/common/Button.svelte';
	import ArrowLeft from '~icons/carbon/arrow-left';

	let { params } = $props();

	const artifact = $derived(await watchArtifact(params.id));
</script>

<svelte:head>
	{#if !artifact}<title>squim</title>{/if}
</svelte:head>

{#key params.id}
	{#if artifact?.kind === 'markdown'}
		<MarkdownView doc={artifact} />
	{:else if artifact}
		<DiagramView diagram={artifact} />
	{:else}
		<main
			class="grid h-dvh place-content-center justify-items-center gap-4 bg-canvas bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:20px_20px]"
		>
			<p class="text-sm text-ink-muted">This page doesn't exist or was deleted.</p>
			{#if page.data.user}
				<Button variant="outline" href={resolve('/(app)')}>
					<ArrowLeft aria-hidden="true" class="size-4" />
					All artifacts
				</Button>
			{/if}
		</main>
	{/if}
{/key}
