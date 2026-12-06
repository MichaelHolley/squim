<script lang="ts">
	import { page } from '$app/state';
	import { shareArtifact, unshareArtifact } from '#lib/artifact.remote.js';
	import { reportFailure } from '#lib/report-failure.js';
	import { artifactNouns, type Person } from '#lib/artifact/schema.js';
	import type { EditableArtifact } from '#lib/artifact/views.js';
	import UserMultiple from '~icons/carbon/user-multiple';
	import AuthField from '#lib/components/auth/AuthField.svelte';
	import Button from '#lib/components/common/Button.svelte';

	let { artifact }: { artifact: EditableArtifact } = $props();

	const id = $props.id();
	const popoverId = `${id}-people`;
	const share = $derived(shareArtifact.for(artifact.id));
	const me = $derived(page.data.user?.id);
	const noun = $derived(artifactNouns[artifact.kind]);

	let removing = $state<string | null>(null);

	async function remove(editor: Person) {
		if (removing) return;
		if (
			editor.id === me &&
			!confirm(`Leave “${artifact.title}”? You lose access until someone adds you again.`)
		)
			return;

		removing = editor.id;
		try {
			await unshareArtifact({ id: artifact.id, userId: editor.id });
		} catch (error) {
			await reportFailure(error);
		} finally {
			removing = null;
		}
	}
</script>

{#snippet person(who: Person)}
	<div class="min-w-0">
		<p class="truncate text-sm font-medium text-ink">
			{who.name}{#if who.id === me}<span class="font-normal text-ink-muted"> (you)</span>{/if}
		</p>
		<p class="truncate text-xs text-ink-muted">{who.email}</p>
	</div>
{/snippet}

<Button variant="outline" type="button" popovertarget={popoverId}>
	<UserMultiple aria-hidden="true" class="size-4" />
	Share
</Button>
<div
	id={popoverId}
	popover="auto"
	role="dialog"
	aria-labelledby="{popoverId}-title"
	class="people w-80 rounded-lg bg-surface p-4 shadow-[0_0_0_1px_var(--color-line),0_12px_32px_-12px_rgb(15_23_42/0.3)]"
>
	<h2 id="{popoverId}-title" class="text-sm font-semibold text-ink">People with access</h2>
	<ul class="mt-3 grid gap-3">
		<li class="flex items-center justify-between gap-3">
			{@render person(artifact.owner)}
			<span class="shrink-0 text-xs text-ink-faint">Owner</span>
		</li>
		{#each artifact.editors as editor (editor.id)}
			<li class="flex items-center justify-between gap-3">
				{@render person(editor)}
				<button
					type="button"
					class="shrink-0 rounded px-2 py-1 text-xs font-medium text-ink-soft hover:bg-danger-wash hover:text-danger-strong focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-progress disabled:opacity-60"
					aria-label={editor.id === me ? `Leave this ${noun}` : `Remove ${editor.name}`}
					disabled={removing === editor.id}
					onclick={() => remove(editor)}
				>
					{editor.id === me ? 'Leave' : 'Remove'}
				</button>
			</li>
		{/each}
	</ul>
	<form
		{...share.enhance(async (form) => {
			try {
				if (await form.submit()) form.element.reset();
			} catch (error) {
				await reportFailure(error);
			}
		})}
		class="mt-4 grid gap-3 border-t border-line pt-4"
	>
		<input {...share.fields.id.as('hidden', artifact.id)} />
		<AuthField
			label="Add an editor by their squim email"
			issues={share.fields.email.issues()}
			{...share.fields.email.as('email')}
			autocomplete="off"
			spellcheck="false"
			required
		/>
		<Button pending={share.pending} class="justify-self-start">Add editor</Button>
	</form>
	<p class="mt-3 text-xs text-ink-muted">
		Editors see earlier revisions, edit through their agents, change visibility and manage editors.
		Only the owner can delete the {noun}.
	</p>
</div>

<style>
	@supports (position-area: block-end) {
		.people {
			inset: auto;
			margin: 0.375rem 0 0;
			position-area: block-end span-inline-start;
			position-try-fallbacks:
				flip-block,
				flip-inline,
				flip-block flip-inline;
		}
	}

	/* The trigger sits fixed in the top-right corner, so a static spot below it stands in for anchoring. */
	@supports not (position-area: block-end) {
		.people {
			inset: 4rem 1.25rem auto auto;
			margin: 0;
		}
	}
</style>
