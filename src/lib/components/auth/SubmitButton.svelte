<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		pending,
		secondary = false,
		children
	}: { pending: number; secondary?: boolean; children: Snippet } = $props();
</script>

<button
	disabled={pending > 0}
	class="w-full rounded-sm px-4 py-2 text-sm font-medium outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-progress disabled:opacity-60 {secondary
		? 'bg-white text-slate-900 shadow-[0_0_0_1px_#cbd5e1] hover:shadow-[0_0_0_1.5px_#0f172a]'
		: 'bg-slate-900 text-white hover:bg-slate-700'}"
>
	{@render children()}
</button>
