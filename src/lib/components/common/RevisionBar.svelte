<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { age } from '#lib/time.js';
	import ChevronLeft from '~icons/carbon/chevron-left';
	import ChevronRight from '~icons/carbon/chevron-right';
	import Button from '#lib/components/common/Button.svelte';

	let {
		revision,
		latest,
		onstep,
		aside,
		children,
		class: className
	}: {
		revision: { n: number; at: string; message: string };
		latest: number;
		onstep: (n: number) => void;
		aside?: Snippet;
		children?: Snippet;
		class?: ClassValue;
	} = $props();

	const isLatest = $derived(revision.n === latest);
</script>

<div
	class={[
		'fixed bottom-5 left-1/2 z-10 flex w-max max-w-[calc(100%-2.5rem)] -translate-x-1/2 flex-col gap-2',
		className
	]}
>
	{@render aside?.()}

	<nav
		aria-label="Revisions"
		class="flex items-center gap-3 rounded-lg bg-surface p-1.5 text-sm shadow-[0_0_0_1px_var(--color-line),0_12px_32px_-12px_rgb(15_23_42/0.3)]"
	>
		<div class="flex items-center gap-1">
			<Button
				variant="outline"
				type="button"
				class="px-2"
				aria-label="Previous revision"
				disabled={revision.n <= 1}
				onclick={() => onstep(revision.n - 1)}
			>
				<ChevronLeft aria-hidden="true" class="size-4" />
			</Button>
			<span class="px-1 font-mono text-xs whitespace-nowrap text-ink-soft" aria-live="polite">
				rev {revision.n} of {latest}
			</span>
			<Button
				variant="outline"
				type="button"
				class="px-2"
				aria-label="Next revision"
				disabled={isLatest}
				onclick={() => onstep(revision.n + 1)}
			>
				<ChevronRight aria-hidden="true" class="size-4" />
			</Button>
		</div>

		<p class={['flex min-w-0 items-baseline gap-2 text-ink-soft', !children && 'pr-2']}>
			<span class="max-w-80 truncate text-ink" title={revision.message}>
				{revision.message}
			</span>
			<time
				datetime={revision.at}
				title={new Date(revision.at).toLocaleString()}
				class="text-xs whitespace-nowrap"
			>
				{age(revision.at)}
			</time>
		</p>

		{#if !isLatest}
			<Button variant="outline" type="button" class="px-3 py-1.5" onclick={() => onstep(latest)}>
				Latest
			</Button>
		{/if}

		{@render children?.()}
	</nav>
</div>
