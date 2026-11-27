<script lang="ts">
	let { issues }: { issues: { message: string }[] | undefined } = $props();
</script>

<div role="alert" class="empty:hidden">
	{#each issues ?? [] as issue (issue.message)}
		<p
			class="rounded-sm bg-[#fff1f2] px-3 py-2 text-[13px] text-[#881337] shadow-[0_0_0_1px_#fda4af]"
		>
			{issue.message}
		</p>
	{/each}
</div>
