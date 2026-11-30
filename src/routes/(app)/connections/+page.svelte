<script lang="ts">
	import { resolve } from '$app/paths';
	import { getConnections, revoke } from '#lib/oauth.remote.js';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import Button from '#lib/components/common/Button.svelte';
	import { submitOrReport } from '#lib/report-failure.js';

	const connections = $derived(await getConnections());
	const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
</script>

<svelte:head><title>Connected agents · squim</title></svelte:head>

<main
	class="min-h-dvh bg-slate-50 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:20px_20px]"
>
	<div class="mx-auto max-w-3xl px-6 py-10">
		<Button variant="outline" href={resolve('/(app)')}>
			<ArrowLeft aria-hidden="true" class="size-4" />
			All diagrams
		</Button>
		<h1 class="mt-6 text-2xl font-semibold tracking-tight text-slate-900">Connected agents</h1>
		<p class="mt-1 text-sm text-slate-500">
			Agents you allowed to draw on your diagrams through MCP. Disconnecting one cuts it off
			immediately; it has to ask you again to reconnect.
		</p>

		{#if connections.length === 0}
			<p class="py-24 text-center text-sm text-slate-500">
				No agents connected yet. Add squim's MCP server to your agent and authenticate.
			</p>
		{:else}
			<ul class="mt-8 grid gap-3">
				{#each connections as connection (connection.clientId)}
					{@const form = revoke.for(connection.clientId)}
					<li
						class="flex flex-wrap items-center justify-between gap-4 rounded-sm bg-white px-4 py-3 shadow-[0_0_0_1px_#e2e8f0]"
					>
						<div class="min-w-0">
							<p class="truncate font-medium text-slate-900">{connection.name}</p>
							<p class="text-xs text-slate-500">
								Connected {formatDate.format(connection.connectedAt)} · {connection.scopes.join(
									', '
								)}
							</p>
						</div>
						<form {...form.enhance(submitOrReport)}>
							<input {...form.fields.clientId.as('hidden', connection.clientId)} />
							<Button variant="outline" pending={form.pending}>Disconnect</Button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>
