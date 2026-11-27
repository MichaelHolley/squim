<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Props = { pending?: number; children: Snippet } & (
		({ href: string } & HTMLAnchorAttributes) | ({ href?: never } & HTMLButtonAttributes)
	);

	let { pending = 0, children, class: className, ...rest }: Props = $props();

	const classes = $derived([
		'inline-flex items-center justify-center rounded-sm bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-[0_0_0_1px_#60a5fa,0_0_12px_2px_rgb(59_130_246/0.55),0_0_32px_8px_rgb(59_130_246/0.25)] outline-offset-4 transition-[background-color,box-shadow] hover:bg-blue-500 hover:shadow-[0_0_0_1px_#93c5fd,0_0_16px_4px_rgb(59_130_246/0.7),0_0_44px_12px_rgb(59_130_246/0.35)] focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-progress disabled:opacity-60',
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
