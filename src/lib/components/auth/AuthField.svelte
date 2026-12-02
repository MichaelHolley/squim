<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	let {
		label,
		issues,
		...input
	}: { label: string; issues: { message: string }[] | undefined } & HTMLInputAttributes = $props();

	const id = $props.id();
	const message = $derived(issues?.[0]?.message);
</script>

<div class="grid gap-1.5">
	<label for={id} class="text-[13px] font-medium text-ink-soft">{label}</label>
	<input
		{id}
		aria-describedby={message ? `${id}-issue` : undefined}
		{...input}
		class="rounded-sm bg-surface px-3 py-2 text-sm text-ink shadow-[0_0_0_1px_var(--color-line-strong)] outline-none focus-visible:outline-2 focus-visible:outline-accent aria-invalid:shadow-[0_0_0_1px_#f43f5e]"
	/>
	{#if message}
		<p id="{id}-issue" class="text-[13px] text-danger-strong">{message}</p>
	{/if}
</div>
