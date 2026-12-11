<script lang="ts">
	import type { SceneDiff } from '#lib/diagram/diff.js';
	import { changeColors, lightDark } from '#lib/diagram/theme.js';

	let { diff }: { diff: SceneDiff } = $props();
</script>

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
