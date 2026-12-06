<script lang="ts">
	import { resolve } from '$app/paths';
	import { signOut } from '#lib/auth.remote.js';
	import { watchArtifacts } from '#lib/artifact.remote.js';
	import Button from '#lib/components/common/Button.svelte';
	import DiagramSheet from '#lib/components/canvas/DiagramSheet.svelte';
	import MarkdownSheet from '#lib/components/markdown/MarkdownSheet.svelte';

	let { data } = $props();

	const artifacts = $derived(await watchArtifacts());

	const count = (kind: 'diagram' | 'markdown', noun: string) => {
		const n = artifacts.filter((a) => a.kind === kind).length;
		return `${n} ${noun}${n === 1 ? '' : 's'}`;
	};

	let search = $state('');

	const matches = $derived.by(() => {
		const needle = search.trim().toLowerCase();
		return needle
			? artifacts.filter(
					(a) => a.title.toLowerCase().includes(needle) || a.key.toLowerCase().includes(needle)
				)
			: artifacts;
	});
</script>

<svelte:head><title>Artifacts · squim</title></svelte:head>

<main
	class="min-h-dvh bg-canvas bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:20px_20px]"
>
	<div class="mx-auto max-w-6xl px-6 py-10">
		<header class="mb-8 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="text-2xl font-semibold tracking-tight text-ink">Artifacts</h1>
				<p class="mt-1 text-sm text-ink-muted">
					{count('diagram', 'diagram')} and {count('markdown', 'document')}, newest first. Open one
					to follow it live.
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-4">
				{#if artifacts.length > 1}
					<label class="block">
						<span class="sr-only">Filter by title or key</span>
						<input
							type="search"
							bind:value={search}
							placeholder="Filter by title or key"
							class="w-64 rounded-sm bg-surface px-3 py-2 text-sm text-ink shadow-[0_0_0_1px_var(--color-line-strong)] outline-none placeholder:text-ink-faint focus-visible:shadow-[0_0_0_2px_var(--color-accent)]"
						/>
					</label>
				{/if}
				<form {...signOut} class="flex items-center gap-3 text-sm">
					<span class="text-ink-soft">{data.user?.name}</span>
					<Button variant="outline" href={resolve('/(app)/settings')}>Settings</Button>
					<Button variant="outline" pending={signOut.pending}>Sign out</Button>
				</form>
			</div>
		</header>

		{#if artifacts.length === 0}
			<p class="py-24 text-center text-sm text-ink-muted">
				Nothing here yet. Ask an agent to draw a diagram or write a document and it will show up
				here.
				<br />
				<a class="text-accent underline" href="{resolve('/(app)/settings')}#agents">
					How to connect an agent
				</a>
			</p>
		{:else if matches.length === 0}
			<p class="py-24 text-center text-sm text-ink-muted">
				Nothing matches “{search}”. Try part of a title or key.
			</p>
		{:else}
			<ul class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{#each matches as artifact (artifact.id)}
					<li class="contents">
						{#if artifact.kind === 'markdown'}
							<MarkdownSheet doc={artifact} />
						{:else}
							<DiagramSheet diagram={artifact} />
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>
