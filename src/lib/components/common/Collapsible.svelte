<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLDetailsAttributes } from 'svelte/elements';
	import ChevronRight from '~icons/carbon/chevron-right';

	type Props = { summary: string; children: Snippet } & HTMLDetailsAttributes;

	let { summary, children, class: className, ...rest }: Props = $props();
</script>

<details
	{...rest}
	class={['group rounded-sm bg-surface shadow-[0_0_0_1px_var(--color-line)]', className]}
>
	<summary
		class="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium text-ink select-none [&::-webkit-details-marker]:hidden"
	>
		<ChevronRight
			aria-hidden="true"
			class="size-4 text-ink-muted transition-transform group-open:rotate-90 motion-reduce:transition-none"
		/>
		{summary}
	</summary>
	<div class="px-4 pb-4">
		{@render children()}
	</div>
</details>
