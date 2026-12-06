<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type { ArtifactSummary } from '#lib/artifact/views.js';
	import { age } from '#lib/time.js';

	let { artifact, children }: { artifact: ArtifactSummary; children: Snippet } = $props();
</script>

<a
	href={resolve('/(app)/[id=artifactId]', { id: artifact.id })}
	class="flex flex-col overflow-hidden rounded-sm bg-surface shadow-[0_0_0_1px_var(--color-line-strong)] outline-offset-4 transition-shadow hover:shadow-[0_0_0_1.5px_var(--color-accent-line-strong)] focus-visible:outline-2 focus-visible:outline-accent"
>
	<div class="relative aspect-[4/3] overflow-hidden">
		{@render children()}
	</div>
	<div class="flex items-baseline justify-between gap-4 border-t border-line-strong px-4 py-3">
		<div class="min-w-0">
			<h2 class="truncate text-[15px] font-semibold text-ink">{artifact.title}</h2>
			<p class="truncate text-xs text-ink-muted">
				<span class="font-mono">{artifact.key}</span>
				{#if artifact.sharedBy}· shared by {artifact.sharedBy}{/if}
			</p>
		</div>
		<dl class="shrink-0 text-right text-xs text-ink-muted">
			<dt class="sr-only">Revision</dt>
			<dd class="font-mono text-ink-soft">rev {artifact.n}</dd>
			<dt class="sr-only">Last changed</dt>
			<dd><time datetime={artifact.at}>{age(artifact.at)}</time></dd>
		</dl>
	</div>
</a>
