<script lang="ts">
	let { issues }: { issues: { message: string }[] | undefined } = $props();
</script>

<div role="alert" class="empty:hidden">
	{#each issues ?? [] as issue (issue.message)}
		<p
			class="rounded-sm bg-danger-wash px-3 py-2 text-[13px] text-danger-strong shadow-[0_0_0_1px_var(--color-danger-line)]"
		>
			{issue.message}
		</p>
	{/each}
</div>
