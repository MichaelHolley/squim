<script lang="ts">
	import { resolve } from '$app/paths';
	import { signUp } from '#lib/auth.remote.js';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import AuthFrame from '#lib/components/auth/AuthFrame.svelte';
	import FormIssues from '#lib/components/auth/FormIssues.svelte';
	import Button from '#lib/components/common/Button.svelte';

	let { data } = $props();
</script>

<AuthFrame title="Create an account" github={data.githubEnabled ? data.next : undefined}>
	{#if data.emailPasswordEnabled}
		<form {...signUp} class="grid gap-4">
			<AuthField
				label="Name"
				issues={signUp.fields.name.issues()}
				{...signUp.fields.name.as('text')}
				autocomplete="name"
				required
			/>
			<AuthField
				label="Email"
				issues={signUp.fields.email.issues()}
				{...signUp.fields.email.as('email')}
				autocomplete="email"
				required
			/>
			<AuthField
				label="Password"
				issues={signUp.fields._password.issues()}
				{...signUp.fields._password.as('password')}
				autocomplete="new-password"
				minlength={8}
				required
			/>
			{#if data.next.redirectTo}
				<input {...signUp.fields.redirectTo.as('hidden', data.next.redirectTo)} />
			{/if}
			{#if data.next.oauthQuery}
				<input {...signUp.fields.oauthQuery.as('hidden', data.next.oauthQuery)} />
			{/if}
			<FormIssues issues={signUp.fields.issues()} />
			<Button pending={signUp.pending} class="w-full">Create account</Button>
		</form>
	{/if}

	{#snippet footer()}
		{#if data.emailPasswordEnabled}
			Already have an account?
			<a
				href="{resolve('/sign-in')}{data.search}"
				class="text-slate-900 underline underline-offset-2"
			>
				Sign in
			</a>
		{/if}
	{/snippet}
</AuthFrame>
