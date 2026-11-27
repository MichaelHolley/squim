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
	<label for={id} class="text-[13px] font-medium text-slate-700">{label}</label>
	<input
		{id}
		aria-describedby={message ? `${id}-issue` : undefined}
		{...input}
		class="rounded-sm bg-white px-3 py-2 text-sm text-slate-900 shadow-[0_0_0_1px_#cbd5e1] outline-none focus-visible:outline-2 focus-visible:outline-blue-700 aria-invalid:shadow-[0_0_0_1px_#f43f5e]"
	/>
	{#if message}
		<p id="{id}-issue" class="text-[13px] text-[#881337]">{message}</p>
	{/if}
</div>
