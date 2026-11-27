<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { signInWithGitHub } from '#lib/auth.remote.js';
	import SubmitButton from './SubmitButton.svelte';

	let {
		title,
		githubEnabled,
		children,
		footer
	}: { title: string; githubEnabled: boolean; children: Snippet; footer: Snippet } = $props();

	const headingId = $props.id();
</script>

<svelte:head><title>{title} · squim</title></svelte:head>

<main
	class="grid min-h-dvh place-items-center bg-slate-50 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:20px_20px] px-4 py-20"
>
	<a
		href={resolve('/d')}
		class="absolute top-5 left-6 text-base font-semibold text-slate-800 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
	>
		squim
	</a>

	<div class="w-full max-w-sm">
		<!-- Drawn like a squim group frame, so the form reads as part of the canvas. -->
		<section
			aria-labelledby={headingId}
			class="rounded-2xl border border-dashed border-slate-400/70 bg-white/55 p-6 sm:p-8"
		>
			<h1 id={headingId} class="mb-6 text-xl font-semibold tracking-tight text-slate-900">
				{title}
			</h1>
			{@render children()}
			{#if githubEnabled}
				<form {...signInWithGitHub} class="mt-3">
					<SubmitButton pending={signInWithGitHub.pending} secondary>
						Continue with GitHub
					</SubmitButton>
				</form>
			{/if}
		</section>
		<p class="mt-4 px-2 text-sm text-slate-500">{@render footer()}</p>
	</div>
</main>
