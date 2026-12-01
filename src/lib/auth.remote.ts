import { form, getRequestEvent } from '$app/server';
import { error, invalid, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { deleteAccount as removeAccount } from '#lib/server/account.js';
import { auth, jsonRequestHeaders } from '#lib/server/auth.js';
import { requireUser, returnPathSchema } from '#lib/server/guard.js';

const email = z.email('Enter a valid email address');

const continuation = {
	redirectTo: returnPathSchema.optional(),
	oauthQuery: z.string().optional()
};

const oauthRedirectSchema = z.object({ redirect: z.literal(true), url: z.string() });

async function orInvalid<T>(request: Promise<T>): Promise<T> {
	try {
		return await request;
	} catch (e) {
		if (e instanceof APIError) invalid(e.message);
		throw e;
	}
}

/** The oauth-provider plugin reads `oauth_query` in a before-hook, so it isn't part of the sign-in endpoints' body types. */
function withOAuthQuery<T extends object>(body: T, oauthQuery: string | undefined): T {
	return oauthQuery ? { ...body, oauth_query: oauthQuery } : body;
}

/** A sign-in that carried an OAuth query answers with the authorization's next step, which better-auth has already validated. */
function continueTo(result: unknown, redirectTo = '/'): never {
	const oauth = oauthRedirectSchema.safeParse(result);
	if (oauth.success) redirect(303, oauth.data.url, { external: true });
	redirect(303, redirectTo);
}

export const signIn = form(
	z.object({ email, _password: z.string().min(1, 'Enter your password'), ...continuation }),
	async ({ email, _password, redirectTo, oauthQuery }) => {
		const result = await orInvalid(
			auth.api.signInEmail({
				body: withOAuthQuery({ email, password: _password }, oauthQuery),
				headers: jsonRequestHeaders()
			})
		);
		continueTo(result, redirectTo);
	}
);

export const signUp = form(
	z.object({
		name: z.string().trim().min(1, 'Enter your name'),
		email,
		_password: z
			.string()
			.min(8, 'Use at least 8 characters')
			.max(128, 'Use at most 128 characters'),
		...continuation
	}),
	async ({ name, email, _password, redirectTo, oauthQuery }) => {
		const result = await orInvalid(
			auth.api.signUpEmail({
				body: withOAuthQuery({ name, email, password: _password }, oauthQuery),
				headers: jsonRequestHeaders()
			})
		);
		continueTo(result, redirectTo);
	}
);

export const signInWithGitHub = form(z.object(continuation), async ({ redirectTo, oauthQuery }) => {
	const { url } = await auth.api.signInSocial({
		body: withOAuthQuery({ provider: 'github', callbackURL: redirectTo ?? '/' }, oauthQuery),
		headers: getRequestEvent().request.headers
	});
	if (!url) error(502, 'GitHub sign-in is unavailable');

	redirect(303, url, { external: ['https://github.com'] });
});

export const signOut = form(async () => {
	await auth.api.signOut({ headers: getRequestEvent().request.headers });
	redirect(303, '/sign-in');
});

export const deleteAccount = form(z.object({ email: z.string() }), async ({ email }, issue) => {
	const user = requireUser();
	if (email.trim().toLowerCase() !== user.email.toLowerCase())
		invalid(issue.email(`Type ${user.email} to confirm`));

	removeAccount(user.id);

	await auth.api.signOut({ headers: getRequestEvent().request.headers });
	redirect(303, '/sign-in');
});
