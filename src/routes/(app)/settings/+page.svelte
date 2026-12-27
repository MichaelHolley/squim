<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { deleteAccount } from '#lib/auth.remote.js';
	import { getConnections, revoke } from '#lib/oauth.remote.js';
	import ArrowLeft from '~icons/carbon/arrow-left';
	import ChevronRight from '~icons/carbon/chevron-right';
	import Download from '~icons/carbon/download';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import Button from '#lib/components/common/Button.svelte';
	import { submitOrReport } from '#lib/report-failure.js';

	let { data } = $props();

	const connections = $derived(await getConnections());
	const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
	const mcpUrl = $derived(`${page.url.origin}/mcp`);

	const sectionTitle = 'text-lg font-semibold tracking-tight text-ink';
	const sectionLead = 'mt-1 text-sm text-ink-muted';
</script>

<svelte:head><title>Settings · squim</title></svelte:head>

<main>
	<div class="mx-auto max-w-3xl px-6 py-10">
		<Button variant="outline" href={resolve('/(app)')}>
			<ArrowLeft aria-hidden="true" class="size-4" />
			All artifacts
		</Button>
		<h1 class="mt-6 text-2xl font-semibold tracking-tight text-ink">Settings</h1>
		<p class="mt-1 text-sm text-ink-muted">
			Signed in as {data.user?.name} ({data.user?.email}).
		</p>

		<section id="agents" class="mt-10 scroll-mt-10">
			<h2 class={sectionTitle}>Connected agents</h2>
			<p class={sectionLead}>
				Agents you allowed to work on your diagrams and documents through MCP. Disconnecting one
				cuts it off immediately; it has to ask you again to reconnect.
			</p>

			<details
				open={connections.length === 0}
				class="group mt-6 rounded-sm bg-surface shadow-[0_0_0_1px_var(--color-line)]"
			>
				<summary
					class="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium text-ink select-none [&::-webkit-details-marker]:hidden"
				>
					<ChevronRight
						aria-hidden="true"
						class="size-4 text-ink-muted transition-transform group-open:rotate-90 motion-reduce:transition-none"
					/>
					How to connect an agent
				</summary>
				<ol class="grid list-decimal gap-3 pr-4 pb-4 pl-10 text-sm text-ink-soft">
					<li>
						Add squim's MCP server to your agent. In Claude Code run
						<pre
							class="mt-1 overflow-x-auto rounded-sm bg-surface-sunken px-3 py-2 text-xs text-ink"><code
								>claude mcp add --transport http squim {mcpUrl}</code
							></pre>
						Cursor, VS Code and other clients that speak MCP over streamable HTTP work too: add
						<code class="rounded-sm bg-surface-sunken px-1 text-xs text-ink">{mcpUrl}</code> as an HTTP
						server.
					</li>
					<li>
						Authenticate. In Claude Code run
						<code class="rounded-sm bg-surface-sunken px-1 text-xs text-ink">/mcp</code>
						and choose <strong>Authenticate</strong>. Your browser opens, you allow the agent, and
						it shows up on this page.
					</li>
					<li>
						Ask the agent for a diagram or a document, e.g.
						<em>“Draw our checkout architecture with squim”</em>, and watch it appear under
						<a class="text-accent underline" href={resolve('/(app)')}>All artifacts</a>.
					</li>
				</ol>
			</details>

			{#if connections.length === 0}
				<p class="py-10 text-center text-sm text-ink-muted">
					No agents connected yet. Follow the steps above to connect one.
				</p>
			{:else}
				<ul class="mt-4 grid gap-3">
					{#each connections as connection (connection.clientId)}
						{@const form = revoke.for(connection.clientId)}
						<li
							class="flex flex-wrap items-center justify-between gap-4 rounded-sm bg-surface px-4 py-3 shadow-[0_0_0_1px_var(--color-line)]"
						>
							<div class="min-w-0">
								<p class="truncate font-medium text-ink">{connection.name}</p>
								<p class="text-xs text-ink-muted">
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
		</section>

		<section class="mt-12">
			<h2 class={sectionTitle}>Your data</h2>
			<p class={sectionLead}>
				A zip with the latest revision of every diagram and document you own or edit: each diagram
				as an SVG and as JSON with its scene and layout, each document as a markdown file.
			</p>
			<Button variant="outline" href={resolve('/(app)/settings/export')} download class="mt-4">
				<Download aria-hidden="true" class="size-4" />
				Download all diagrams and documents
			</Button>
		</section>

		<section class="mt-12 rounded-sm bg-surface p-5 shadow-[0_0_0_1px_var(--color-danger-line)]">
			<h2 class="text-lg font-semibold tracking-tight text-danger-strong">Delete account</h2>
			<p class={sectionLead}>
				Deletes your account, every diagram and document you own alone with all its revisions, and
				disconnects all agents. Public links to those stop working. One you shared passes, with its
				revisions and link, to the editor added first, and you lose access to those others shared
				with you. This cannot be undone, so download your diagrams and documents first if you want
				to keep them.
			</p>
			<form {...deleteAccount} class="mt-4 grid max-w-sm gap-4">
				<AuthField
					label="Type your email to confirm"
					issues={deleteAccount.fields.email.issues()}
					{...deleteAccount.fields.email.as('text')}
					placeholder={data.user?.email}
					autocomplete="off"
					spellcheck="false"
					required
				/>
				<Button variant="danger" pending={deleteAccount.pending} class="justify-self-start">
					Delete account
				</Button>
			</form>
		</section>
	</div>
</main>
