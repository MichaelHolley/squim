import { error, redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import type { User } from 'better-auth';
import { z } from 'zod';
import { emailPasswordEnabled, githubEnabled } from '#lib/server/auth.js';

const probeOrigin = 'http://squim.invalid';

/**
 * Same-origin paths only, so a crafted sign-in link can't bounce the user to another site.
 * Judged by how a browser resolves the path, since it strips tabs and newlines and reads `\` as `/`.
 */
export const returnPathSchema = z
	.string()
	.regex(/^\/[\x21-\x7e]*$/)
	.refine((path) => URL.parse(path, probeOrigin)?.origin === probeOrigin);

export const signInPath = (url: URL) =>
	`/sign-in?${new URLSearchParams({ redirectTo: url.pathname + url.search })}`;

/** Where the auth pages send the user once signed in: an OAuth authorization to resume, or a page. */
export type Continuation = { redirectTo?: string; oauthQuery?: string };

export function continuationFrom(url: URL): Continuation {
	// better-auth sends an OAuth sign-in here with only its signed parameters, which must be passed back verbatim.
	if (url.searchParams.has('sig')) return { oauthQuery: url.search.slice(1) };

	const redirectTo = returnPathSchema.safeParse(url.searchParams.get('redirectTo'));
	return redirectTo.success ? { redirectTo: redirectTo.data } : {};
}

export const getUser = (): User | undefined => getRequestEvent().locals.user;

export function requireUser(): User {
	const user = getUser();
	if (!user) error(401, 'Sign in to see your diagrams');
	return user;
}

export function authPageData({ locals, url }: { locals: App.Locals; url: URL }) {
	const next = continuationFrom(url);
	if (locals.user && !next.oauthQuery) redirect(303, next.redirectTo ?? '/');

	return { emailPasswordEnabled, githubEnabled, next, search: url.search };
}
