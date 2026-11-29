<script lang="ts">
	import { shareDiagram, unshareDiagram } from '#lib/diagram.remote.js';
	import type { DiagramView, Member } from '#lib/diagram/schema.js';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import FormIssues from '#lib/components/auth/FormIssues.svelte';
	import Button from '#lib/components/common/Button.svelte';

	let { diagram }: { diagram: DiagramView } = $props();

	const headingId = $props.id();
	let removing = $state<string | null>(null);

	async function remove(member: Member) {
		removing = member.id;
		try {
			await unshareDiagram({ id: diagram.id, editorId: member.id });
		} finally {
			removing = null;
		}
	}
</script>

<section
	aria-labelledby={headingId}
	class="w-80 rounded-sm bg-white p-4 shadow-[0_0_0_1px_#cbd5e1,0_8px_24px_-12px_rgb(15_23_42/0.25)]"
>
	<h2 id={headingId} class="text-sm font-semibold text-slate-900">Editors</h2>
	<p class="mt-1 text-xs text-slate-500">
		Editors can edit this diagram, see its earlier revisions and make it public or private, here and
		through their agents. Only the owner can delete it.
	</p>

	<ul class="mt-4 grid gap-3">
		{#each diagram.members as member (member.id)}
			<li class="flex items-center justify-between gap-3">
				<div class="min-w-0">
					<p class="truncate text-sm text-slate-900">{member.name}</p>
					<p class="truncate text-xs text-slate-500">{member.email}</p>
				</div>
				{#if member.role === 'owner'}
					<span class="shrink-0 text-xs text-slate-500">Owner</span>
				{:else}
					<Button
						variant="outline"
						type="button"
						pending={removing === member.id ? 1 : 0}
						onclick={() => remove(member)}
					>
						Remove
					</Button>
				{/if}
			</li>
		{/each}
	</ul>

	<form {...shareDiagram} class="mt-4 grid gap-3 border-t border-slate-200 pt-4">
		<input {...shareDiagram.fields.id.as('hidden', diagram.id)} />
		<AuthField
			label="Add an editor by their squim email"
			issues={shareDiagram.fields.email.issues()}
			{...shareDiagram.fields.email.as('email')}
			autocomplete="off"
			required
		/>
		<FormIssues issues={shareDiagram.fields.issues()} />
		<Button pending={shareDiagram.pending}>Add editor</Button>
	</form>
</section>
