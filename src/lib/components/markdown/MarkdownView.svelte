<script lang="ts">
	import type { MarkdownView } from '#lib/markdown/schema.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getMarkdownRevision } from '#lib/artifact.remote.js';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import Download from '~icons/carbon/download';
	import ArtifactActions from '#lib/components/common/ArtifactActions.svelte';
	import ArtifactPeople from '#lib/components/common/ArtifactPeople.svelte';
	import Button from '#lib/components/common/Button.svelte';
	import RevisionBar from '#lib/components/common/RevisionBar.svelte';

	let { doc: latest }: { doc: MarkdownView } = $props();

	let pinned = $state<number | null>(null);

	const doc = $derived(
		pinned !== null
			? { ...latest, ...(await getMarkdownRevision({ id: latest.id, n: pinned })) }
			: latest
	);

	const downloadHref = $derived(
		resolve('/(app)/[id=artifactId].md', { id: doc.id }) + (doc.canEdit ? `?revision=${doc.n}` : '')
	);

	function step(n: number) {
		pinned = n < latest.n ? n : null;
	}
</script>

<svelte:head>
	<title>{doc.title} · squim</title>
</svelte:head>

<main
	class="min-h-dvh bg-canvas bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:20px_20px] pb-32"
>
	<header class="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
		<div class="flex min-w-0 items-center gap-3">
			{#if page.data.user}
				<Button variant="outline" href={resolve('/(app)')}>
					<ArrowLeft aria-hidden="true" class="size-4" />
					All artifacts
				</Button>
			{/if}
			<h1 class="truncate text-base font-semibold text-ink">{doc.title}</h1>
			<span class="font-mono text-xs whitespace-nowrap text-ink-faint">
				{doc.key} · rev {doc.n}{doc.public ? ' · public' : ''}
			</span>
		</div>
		<div class="flex gap-2">
			<Button href={downloadHref} download="{doc.key}.md">
				<Download aria-hidden="true" class="size-4" />
				Download .md
			</Button>
			{#if doc.canEdit}
				<ArtifactPeople artifact={doc} />
				<ArtifactActions artifact={doc} />
			{/if}
		</div>
	</header>

	<article
		class="mx-auto max-w-3xl rounded-sm bg-surface px-6 py-8 shadow-[0_0_0_1px_var(--color-line-strong)] sm:px-12 sm:py-12"
	>
		<div class="prose max-w-none prose-squim">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- rendered on the server with raw HTML escaped -->
			{@html doc.html}
		</div>
	</article>

	{#if doc.canEdit}
		<RevisionBar revision={doc} latest={latest.n} onstep={step} />
	{/if}
</main>
