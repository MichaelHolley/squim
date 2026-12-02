<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import type { SceneDiff } from '#lib/diagram/diff.js';
	import type { DiagramRevision } from '#lib/diagram/schema.js';
	import { changeColors, lightDark } from '#lib/diagram/theme.js';
	import { age } from '#lib/time.js';
	import ChevronLeft from '~icons/carbon/chevron-left';
	import ChevronRight from '~icons/carbon/chevron-right';
	import Button from '#lib/components/common/Button.svelte';

	let {
		diagram,
		latest,
		diff,
		showChanges = $bindable(),
		onstep,
		class: className
	}: {
		diagram: DiagramRevision;
		latest: number;
		diff?: SceneDiff;
		showChanges: boolean;
		onstep: (n: number) => void;
		class?: ClassValue;
	} = $props();

	const isLatest = $derived(diagram.n === latest);
</script>

<div
	class={[
		'absolute bottom-5 left-1/2 z-10 flex w-max max-w-[calc(100%-2.5rem)] -translate-x-1/2 flex-col gap-2',
		className
	]}
>
	{#if diff}
		<div
			class="flex flex-wrap items-baseline gap-x-4 gap-y-1 self-center rounded-md bg-surface px-3 py-2 text-xs text-ink-soft shadow-[0_0_0_1px_var(--color-line),0_6px_16px_-8px_rgb(15_23_42/0.25)]"
		>
			{#each Object.entries(changeColors) as [change, color] (change)}
				<span class="flex items-center gap-1.5">
					<span class="size-2.5 rounded-full" style:background-color={lightDark(color)}></span>
					{change}
				</span>
			{/each}
			{#if diff.removed.length}
				<span class="min-w-0">
					<span class="font-semibold text-ink-soft">removed</span>
					<ul class="inline">
						{#each diff.removed as element (`${element.kind}:${element.id}`)}
							<li class="inline after:content-[',_'] last:after:content-none">
								<span class="text-ink-faint">{element.kind}</span>
								<span class="text-ink line-through decoration-rose-500">{element.name}</span>
							</li>
						{/each}
					</ul>
				</span>
			{/if}
		</div>
	{/if}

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
				disabled={diagram.n <= 1}
				onclick={() => onstep(diagram.n - 1)}
			>
				<ChevronLeft aria-hidden="true" class="size-4" />
			</Button>
			<span class="px-1 font-mono text-xs whitespace-nowrap text-ink-soft" aria-live="polite">
				rev {diagram.n} of {latest}
			</span>
			<Button
				variant="outline"
				type="button"
				class="px-2"
				aria-label="Next revision"
				disabled={isLatest}
				onclick={() => onstep(diagram.n + 1)}
			>
				<ChevronRight aria-hidden="true" class="size-4" />
			</Button>
		</div>

		<p class="flex min-w-0 items-baseline gap-2 text-ink-soft">
			<span class="max-w-80 truncate text-ink" title={diagram.message}>
				{diagram.message}
			</span>
			<time
				datetime={diagram.at}
				title={new Date(diagram.at).toLocaleString()}
				class="text-xs whitespace-nowrap"
			>
				{age(diagram.at)}
			</time>
		</p>

		{#if !isLatest}
			<Button variant="outline" type="button" class="px-3 py-1.5" onclick={() => onstep(latest)}>
				Latest
			</Button>
		{/if}

		<label class="flex items-center gap-2 pr-2 whitespace-nowrap text-ink-soft select-none">
			<input type="checkbox" bind:checked={showChanges} class="size-4" />
			Highlight changes
		</label>
	</nav>
</div>
