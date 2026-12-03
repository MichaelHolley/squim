<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Props = { variant?: 'solid' | 'outline' | 'danger'; pending?: number; children: Snippet } & (
		({ href: string } & HTMLAnchorAttributes) | ({ href?: never } & HTMLButtonAttributes)
	);

	let { variant = 'solid', pending = 0, children, class: className, ...rest }: Props = $props();

	const variants = {
		solid:
			'bg-blue-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(30_64_175/0.35),0_6px_16px_-6px_rgb(37_99_235/0.55)] hover:bg-blue-500 active:bg-blue-700 active:shadow-[inset_0_1px_2px_rgb(30_58_138/0.4)]',
		outline:
			'bg-accent-wash/50 text-accent shadow-[inset_0_0_0_1px_var(--color-accent-line),0_1px_2px_rgb(15_23_42/0.06)] hover:bg-accent-wash hover:shadow-[inset_0_0_0_1px_var(--color-accent-line-strong)] active:bg-accent-tint',
		danger:
			'bg-red-600 text-white shadow-[0_1px_2px_rgb(153_27_27/0.35)] hover:bg-red-500 focus-visible:outline-red-600 active:bg-red-700'
	};

	const classes = $derived([
		'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-[background-color,box-shadow,translate] duration-150 select-none active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-progress disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:translate-y-0',
		variants[variant],
		className
	]);
</script>

{#if rest.href !== undefined}
	<a {...rest as HTMLAnchorAttributes} class={classes}>{@render children()}</a>
{:else}
	<button disabled={pending > 0} {...rest as HTMLButtonAttributes} class={classes}>
		{@render children()}
	</button>
{/if}
