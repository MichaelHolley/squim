<script lang="ts">
	import { consent } from '#lib/oauth.remote.js';
	import AuthFrame from '#lib/components/auth/AuthFrame.svelte';
	import Button from '#lib/components/common/Button.svelte';

	let { data } = $props();
</script>

<AuthFrame title="Connect {data.clientName}">
	<div class="grid gap-4 text-sm text-slate-700">
		<p>
			<strong class="font-semibold text-slate-900">{data.clientName}</strong>
			{#if data.clientHost}<span class="text-slate-500">({data.clientHost})</span>{/if}
			wants to use your squim account as {data.user?.name}. It will be able to:
		</p>
		<ul class="grid list-disc gap-1 pl-5">
			{#each data.scopes as { scope, description } (scope)}
				<li>{description}</li>
			{/each}
		</ul>
		<p class="text-slate-500">
			After you allow it, you'll be sent back to
			<span class="font-mono text-slate-700">{data.redirectTarget}</span>.
			{#if data.clientUri}
				<a
					href={data.clientUri}
					rel="noreferrer"
					class="text-slate-900 underline underline-offset-2"
				>
					About this app
				</a>
			{/if}
		</p>

		<form {...consent} class="mt-2 flex gap-3">
			<input {...consent.fields.oauthQuery.as('hidden', data.oauthQuery)} />
			<Button {...consent.fields.decision.as('submit', 'allow')} pending={consent.pending}>
				Allow
			</Button>
			<Button
				variant="outline"
				{...consent.fields.decision.as('submit', 'deny')}
				pending={consent.pending}
			>
				Deny
			</Button>
		</form>
	</div>

	{#snippet footer()}
		You can disconnect it at any time under Connected agents.
	{/snippet}
</AuthFrame>
