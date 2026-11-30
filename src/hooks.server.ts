import type { Handle } from '@sveltejs/kit/hooks';
import { sequence } from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import { auth } from '#lib/server/auth.js';
import { isCrossSiteFormSubmission } from '#lib/server/csrf.js';
import { svelteKitHandler } from 'better-auth/svelte-kit';

const handleBetterAuth: Handle = async ({ event, resolve }) => {
	// OAuth discovery documents live at the origin root, outside better-auth's /api/auth base path.
	if (event.url.pathname.startsWith('/.well-known/')) return auth.handler(event.request);

	const session = await auth.api.getSession({ headers: event.request.headers });

	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}

	return svelteKitHandler({ event, resolve, auth, building });
};

const handleCsrf: Handle = ({ event, resolve }) => {
	if (!dev && isCrossSiteFormSubmission(event.request, event.url)) {
		const message = `Cross-site ${event.request.method} form submissions are forbidden`;
		return event.request.headers.get('accept') === 'application/json'
			? Response.json({ message }, { status: 403 })
			: new Response(message, { status: 403 });
	}
	return resolve(event);
};

export const handle: Handle = sequence(handleCsrf, handleBetterAuth);
