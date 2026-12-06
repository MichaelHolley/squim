<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { on } from 'svelte/events';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { changeVisibility, removeArtifact } from '#lib/artifact.remote.js';
	import { reportFailure } from '#lib/report-failure.js';
	import type { EditableArtifact } from '#lib/artifact/views.js';
	import OverflowMenu from '~icons/carbon/overflow-menu-horizontal';
	import TrashCan from '~icons/carbon/trash-can';
	import View from '~icons/carbon/view';
	import ViewOff from '~icons/carbon/view-off';
	import Button from '#lib/components/common/Button.svelte';

	let { artifact }: { artifact: EditableArtifact } = $props();

	const id = $props.id();
	const triggerId = `${id}-trigger`;
	const menuId = `${id}-menu`;

	let running = $state<'visibility' | 'delete' | null>(null);

	async function run(action: NonNullable<typeof running>, task: () => Promise<unknown>) {
		if (running) return;

		running = action;
		try {
			await task();
		} catch (error) {
			await reportFailure(error);
		} finally {
			running = null;
		}
	}

	let menu = $state<HTMLElement>();

	function toggleVisibility() {
		menu?.hidePopover();

		const makePublic = !artifact.public;
		if (
			makePublic &&
			!confirm(`Make “${artifact.title}” public? Anyone with its URL can view its latest revision.`)
		)
			return;

		return run('visibility', () => changeVisibility({ id: artifact.id, public: makePublic }));
	}

	function deleteArtifact() {
		menu?.hidePopover();

		if (!confirm(`Delete “${artifact.title}” and all its revisions? This cannot be undone.`))
			return;

		return run('delete', async () => {
			await removeArtifact(artifact.id);
			await goto(resolve('/(app)'));
		});
	}

	const menuBehavior: Attachment<HTMLElement> = (root) => {
		const trigger = root.querySelector<HTMLButtonElement>(`#${triggerId}`)!;
		const menu = root.querySelector<HTMLElement>(`#${menuId}`)!;
		const group = menu.querySelector<HTMLElement>('[focusgroup]')!;
		const items = () => [...group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];

		let enterOnOpen = false;

		if (!('command' in HTMLButtonElement.prototype)) trigger.popoverTargetElement = menu;

		const cleanups = [
			on(trigger, 'keydown', (event) => {
				if (event.key === 'Enter' || event.key === ' ') enterOnOpen = true;
				if (event.key !== 'ArrowDown') return;

				event.preventDefault();
				if (menu.matches(':popover-open')) return items()[0]?.focus();
				enterOnOpen = true;
				trigger.click();
			}),
			on(menu, 'toggle', (event) => {
				const open = event.newState === 'open';
				trigger.setAttribute('aria-expanded', String(open));

				if (open && enterOnOpen) items()[0]?.focus();
				enterOnOpen = false;
			}),
			on(menu, 'focusout', (event) => {
				const next = event.relatedTarget as Node | null;
				if (next && !menu.contains(next) && next !== trigger) menu.hidePopover();
			}),
			on(group, 'pointermove', (event) => {
				const item = (event.target as Element).closest('button');
				if (item && !item.disabled && document.activeElement !== item) item.focus();
			})
		];

		if (!('focusGroup' in HTMLElement.prototype)) {
			group.setAttribute('role', 'menu');
			for (const item of group.querySelectorAll('button')) item.setAttribute('role', 'menuitem');

			cleanups.push(
				on(group, 'keydown', (event) => {
					const list = items();
					const current = list.indexOf(document.activeElement as HTMLButtonElement);
					if (current < 0) return;

					const next = {
						ArrowDown: (current + 1) % list.length,
						ArrowUp: (current - 1 + list.length) % list.length,
						Home: 0,
						End: list.length - 1
					}[event.key];
					if (next === undefined) return;

					event.preventDefault();
					list[next].focus({ preventScroll: true });
				})
			);
		}

		return () => cleanups.forEach((cleanup) => cleanup());
	};

	const itemClass =
		'flex w-full items-center gap-2.5 rounded px-3 py-1.5 text-left text-sm font-medium text-ink-soft outline-none select-none focus:bg-accent-wash focus:text-accent-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';
</script>

<div class="contents" {@attach menuBehavior}>
	<Button
		id={triggerId}
		variant="outline"
		type="button"
		class="px-2.5 aria-expanded:bg-accent-tint"
		aria-label="Actions"
		aria-haspopup="menu"
		aria-expanded="false"
		commandfor={menuId}
		command="toggle-popover"
		pending={running ? 1 : 0}
	>
		<OverflowMenu aria-hidden="true" class="size-5" />
	</Button>
	<div
		id={menuId}
		bind:this={menu}
		popover="auto"
		class="menu min-w-44 rounded-lg bg-surface p-1 shadow-[0_0_0_1px_var(--color-line),0_12px_32px_-12px_rgb(15_23_42/0.3)]"
	>
		<div {...{ focusgroup: 'menu nomemory' }} aria-labelledby={triggerId}>
			<button type="button" class={itemClass} onclick={toggleVisibility}>
				{#if artifact.public}
					<ViewOff aria-hidden="true" class="size-4" />
					Make private
				{:else}
					<View aria-hidden="true" class="size-4" />
					Make public
				{/if}
			</button>
			{#if artifact.canDelete}
				<hr class="mx-2 my-1 border-line" />
				<button
					type="button"
					class={[itemClass, 'text-danger focus:bg-danger-wash focus:text-danger-strong']}
					onclick={deleteArtifact}
				>
					<TrashCan aria-hidden="true" class="size-4" />
					Delete
				</button>
			{/if}
		</div>
	</div>
</div>

<style>
	@supports (position-area: block-end) {
		.menu {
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
		.menu {
			inset: 4rem 1.25rem auto auto;
			margin: 0;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.menu {
			opacity: 0;
			translate: 0 -0.25rem;
			transition: opacity, translate, display, overlay;
			transition-duration: 0.15s;
			transition-behavior: allow-discrete;
		}

		.menu:popover-open {
			opacity: 1;
			translate: 0 0;
			transition-duration: 0.1s;
		}

		@starting-style {
			.menu:popover-open {
				opacity: 0;
				translate: 0 -0.25rem;
			}
		}
	}
</style>
