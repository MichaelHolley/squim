<script lang="ts">
	import { resolve } from '$app/paths';
	import { signOut } from '#lib/auth.remote.js';
	import { watchDiagrams } from '#lib/diagram.remote.js';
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
	const featured = $derived(search.trim() ? undefined : matches[0]);
</script>

<svelte:head><title>Diagrams · squim</title></svelte:head>

<main
	class="min-h-dvh bg-slate-50 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:20px_20px]"
>
	<div class="mx-auto max-w-6xl px-6 py-10">
		<header class="mb-8 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="text-2xl font-semibold tracking-tight text-slate-900">Diagrams</h1>
				<p class="mt-1 text-sm text-slate-500">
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
							class="w-64 rounded-sm bg-white px-3 py-2 text-sm text-slate-900 shadow-[0_0_0_1px_#cbd5e1] outline-none placeholder:text-slate-400 focus-visible:shadow-[0_0_0_2px_#1d4ed8]"
						/>
					</label>
				{/if}
				{#if data.user}
					<form {...signOut} class="flex items-baseline gap-3 text-sm">
						<span class="text-slate-700">{data.user.name}</span>
						<button
							class="text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
						>
							Sign out
						</button>
					</form>
				{:else}
					<a
						href={resolve('/sign-in')}
						class="text-sm text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
					>
						Sign in
					</a>
				{/if}
			</div>
		</header>

		{#if diagrams.length === 0}
			<p class="py-24 text-center text-sm text-slate-500">
				Nothing drawn yet. Ask an agent to create a diagram and it will show up here.
			</p>
		{:else if matches.length === 0}
			<p class="py-24 text-center text-sm text-slate-500">
				No diagram matches “{search}”. Try part of a title or key.
			</p>
		{:else}
			<ul class="grid grid-cols-1 items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{#each matches as diagram (diagram.key)}
					<li class="contents">
						<DiagramSheet {diagram} featured={diagram === featured} />
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>
