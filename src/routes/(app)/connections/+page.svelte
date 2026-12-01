<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { disconnectMachine, getConnections, revoke } from '#lib/oauth.remote.js';
	import { age } from '#lib/time.js';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import Button from '#lib/components/common/Button.svelte';
	import Collapsible from '#lib/components/common/Collapsible.svelte';
	import { submitOrReport } from '#lib/report-failure.js';

	const connections = $derived(await getConnections());
	const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
	const mcpUrl = $derived(`${page.url.origin}/mcp`);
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
			Agents you allowed to draw on your diagrams through MCP. Disconnecting an agent cuts it off
			immediately; it has to ask you again to reconnect. Disconnecting one of its machines stops
			that machine within 5 minutes; it has to sign in again to reconnect.
		</p>

		<Collapsible summary="How to connect an agent" open={connections.length === 0} class="mt-8">
			<ol class="grid list-decimal gap-3 pl-6 text-sm text-slate-700">
				<li>
					Add squim's MCP server to your agent. In Claude Code run
					<pre
						class="mt-1 overflow-x-auto rounded-sm bg-slate-100 px-3 py-2 text-xs text-slate-900"><code
							>claude mcp add --transport http squim {mcpUrl}</code
						></pre>
					Cursor, VS Code and other clients that speak MCP over streamable HTTP work too: add
					<code class="rounded-sm bg-slate-100 px-1 text-xs text-slate-900">{mcpUrl}</code> as an HTTP
					server.
				</li>
				<li>
					Authenticate. In Claude Code run
					<code class="rounded-sm bg-slate-100 px-1 text-xs text-slate-900">/mcp</code>
					and choose <strong>Authenticate</strong>. Your browser opens, you allow the agent, and it
					shows up on this page.
				</li>
				<li>
					Ask the agent for a diagram, e.g. <em>“Draw our checkout architecture with squim”</em>,
					and watch it appear under
					<a class="text-blue-700 underline" href={resolve('/(app)')}>All diagrams</a>.
				</li>
			</ol>
		</Collapsible>

		{#if connections.length === 0}
			<p class="py-16 text-center text-sm text-slate-500">
				No agents connected yet. Follow the steps above to connect one.
			</p>
		{:else}
			<ul class="mt-6 grid gap-3">
				{#each connections as connection (connection.clientId)}
					{@const form = revoke.for(connection.clientId)}
					{@const multipleMachines = connection.machines.length > 1}
					<li class="rounded-sm bg-white px-4 py-3 shadow-[0_0_0_1px_#e2e8f0]">
						<div class="flex flex-wrap items-center justify-between gap-4">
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
								<Button variant="outline" pending={form.pending}>
									{multipleMachines ? 'Disconnect all' : 'Disconnect'}
								</Button>
							</form>
						</div>

						{#if multipleMachines}
							<ul class="mt-3 grid gap-2 border-t border-slate-200 pt-3">
								{#each connection.machines as machine (machine.id)}
									{@const machineForm = disconnectMachine.for(machine.id)}
									<li class="flex flex-wrap items-center justify-between gap-4">
										<p class="text-xs text-slate-500">
											Machine connected {formatDate.format(machine.connectedAt)} · last active {age(
												machine.lastActiveAt.toISOString()
											)}
										</p>
										<form {...machineForm.enhance(submitOrReport)}>
											<input {...machineForm.fields.clientId.as('hidden', connection.clientId)} />
											<input {...machineForm.fields.machineId.as('hidden', machine.id)} />
											<Button variant="outline" pending={machineForm.pending}>Disconnect</Button>
										</form>
									</li>
								{/each}
							</ul>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>
