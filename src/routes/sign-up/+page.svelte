<script lang="ts">
	import { resolve } from '$app/paths';
	import { signUp } from '#lib/auth.remote.js';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import AuthFrame from '#lib/components/auth/AuthFrame.svelte';
	import FormIssues from '#lib/components/auth/FormIssues.svelte';
	import SubmitButton from '#lib/components/auth/SubmitButton.svelte';

	let { data } = $props();
</script>

<AuthFrame title="Create an account" githubEnabled={data.githubEnabled}>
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
		<FormIssues issues={signUp.fields.issues()} />
		<SubmitButton pending={signUp.pending}>Create account</SubmitButton>
	</form>

	{#snippet footer()}
		Already have an account?
		<a href={resolve('/sign-in')} class="text-slate-900 underline underline-offset-2">Sign in</a>
	{/snippet}
</AuthFrame>
