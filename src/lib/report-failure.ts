import { isHttpError } from '@sveltejs/kit';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { toast } from 'svelte-sonner';

/** Sends an expired session to sign-in, returning here afterwards; shows any other failure as a toast. */
export async function reportFailure(error: unknown) {
	if (isHttpError(error, 401)) {
		const redirectTo = page.url.pathname + page.url.search;
		// resolve() can't add a query string, so the rule can't see this path is resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		return goto(`${resolve('/sign-in')}?${new URLSearchParams({ redirectTo })}`);
	}

	toast.error(
		isHttpError(error)
			? error.body.message
			: 'Something went wrong. Check your connection and try again.'
	);
}

/** A remote form `enhance` callback that reports a failed submission instead of showing the error page. */
export async function submitOrReport({ submit }: { submit: () => Promise<unknown> }) {
	await submit().catch(reportFailure);
}
