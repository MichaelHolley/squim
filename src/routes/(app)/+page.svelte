<script lang="ts">
	import { resolve } from '$app/paths';
	import { signOut } from '#lib/auth.remote.js';
	import { watchDiagrams } from '#lib/diagram.remote.js';
	import Button from '#lib/components/common/Button.svelte';
	import DiagramSheet from '#lib/components/canvas/DiagramSheet.svelte';

	let { data } = $props();

	const diagrams = $derived(await watchDiagrams());

	let search = $state('');

	const matches = $derived.by(() => {
		const needle = search.trim().toLowerCase();
		return needle
			? diagrams.filter(
					(d) => d.title.toLowerCase().includes(needle) || d.key.toLowerCase().includes(needle)
				)
			: diagrams;
	});
</script>

<svelte:head><title>Diagrams · squim</title></svelte:head>

<main
	class="min-h-dvh bg-canvas bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] [background-size:20px_20px]"
>
	<div class="mx-auto max-w-6xl px-6 py-10">
		<header class="mb-8 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="text-2xl font-semibold tracking-tight text-ink">Diagrams</h1>
				<p class="mt-1 text-sm text-ink-muted">
					{diagrams.length}
					{diagrams.length === 1 ? 'diagram' : 'diagrams'}, newest first. Open one to follow it
					live.
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-4">
				{#if diagrams.length > 1}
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

		{#if diagrams.length === 0}
			<p class="py-24 text-center text-sm text-ink-muted">
				Nothing drawn yet. Ask an agent to create a diagram and it will show up here.
				<br />
				<a class="text-accent underline" href="{resolve('/(app)/settings')}#agents">
					How to connect an agent
				</a>
			</p>
		{:else if matches.length === 0}
			<p class="py-24 text-center text-sm text-ink-muted">
				No diagram matches “{search}”. Try part of a title or key.
			</p>
		{:else}
			<ul class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{#each matches as diagram (diagram.id)}
					<li class="contents">
						<DiagramSheet {diagram} />
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>
