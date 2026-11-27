import { form, getRequestEvent } from '$app/server';
import { error, invalid, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { auth } from '#lib/server/auth.js';

const email = z.email('Enter a valid email address');

async function orInvalid(request: Promise<unknown>) {
	try {
		await request;
	} catch (e) {
		if (e instanceof APIError) invalid(e.message);
		throw e;
	}
}

export const signIn = form(
	z.object({ email, _password: z.string().min(1, 'Enter your password') }),
	async ({ email, _password }) => {
		await orInvalid(auth.api.signInEmail({ body: { email, password: _password } }));
		redirect(303, '/d');
	}
);

export const signUp = form(
	z.object({
		name: z.string().trim().min(1, 'Enter your name'),
		email,
		_password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters')
	}),
	async ({ name, email, _password }) => {
		await orInvalid(auth.api.signUpEmail({ body: { name, email, password: _password } }));
		redirect(303, '/d');
	}
);

export const signInWithGitHub = form(async () => {
	const { url } = await auth.api.signInSocial({
		body: { provider: 'github', callbackURL: '/d' }
	});
	if (!url) error(502, 'GitHub sign-in is unavailable');

	redirect(303, url, { external: ['https://github.com'] });
});

export const signOut = form(async () => {
	await auth.api.signOut({ headers: getRequestEvent().request.headers });
	redirect(303, '/sign-in');
});
