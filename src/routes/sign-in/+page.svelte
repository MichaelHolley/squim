<script lang="ts">
	import { resolve } from '$app/paths';
	import { signIn } from '#lib/auth.remote.js';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import AuthFrame from '#lib/components/auth/AuthFrame.svelte';
	import FormIssues from '#lib/components/auth/FormIssues.svelte';
	import Button from '#lib/components/common/Button.svelte';

	let { data } = $props();
</script>

<AuthFrame title="Sign in" github={data.githubEnabled ? data.next : undefined}>
	{#if data.emailPasswordEnabled}
		<form {...signIn} class="grid gap-4">
			<AuthField
				label="Email"
				issues={signIn.fields.email.issues()}
				{...signIn.fields.email.as('email')}
				autocomplete="email"
				required
			/>
			<AuthField
				label="Password"
				issues={signIn.fields._password.issues()}
				{...signIn.fields._password.as('password')}
				autocomplete="current-password"
				required
			/>
			{#if data.next.redirectTo}
				<input {...signIn.fields.redirectTo.as('hidden', data.next.redirectTo)} />
			{/if}
			{#if data.next.oauthQuery}
				<input {...signIn.fields.oauthQuery.as('hidden', data.next.oauthQuery)} />
			{/if}
			<FormIssues issues={signIn.fields.issues()} />
			<Button pending={signIn.pending} class="w-full">Sign in</Button>
		</form>
	{/if}

	{#snippet footer()}
		{#if data.emailPasswordEnabled}
			No account yet?
			<a
				href="{resolve('/sign-up')}{data.search}"
				class="text-slate-900 underline underline-offset-2"
			>
				Create one
			</a>
		{/if}
	{/snippet}
</AuthFrame>
