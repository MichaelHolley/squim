<script lang="ts">
	import { resolve } from '$app/paths';
	import { signIn } from '#lib/auth.remote.js';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import AuthFrame from '#lib/components/auth/AuthFrame.svelte';
	import FormIssues from '#lib/components/auth/FormIssues.svelte';
	import SubmitButton from '#lib/components/auth/SubmitButton.svelte';

	let { data } = $props();
</script>

<AuthFrame title="Sign in" githubEnabled={data.githubEnabled}>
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
		<FormIssues issues={signIn.fields.issues()} />
		<SubmitButton pending={signIn.pending}>Sign in</SubmitButton>
	</form>

	{#snippet footer()}
		No account yet?
		<a href={resolve('/sign-up')} class="text-slate-900 underline underline-offset-2">
			Create one
		</a>
	{/snippet}
</AuthFrame>
