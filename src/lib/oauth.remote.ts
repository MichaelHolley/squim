import { form, query } from '$app/server';
import { redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { auth, jsonRequestHeaders } from '#lib/server/auth.js';
import { listConnections, revokeConnection } from '#lib/server/connections.js';
import { requireUser } from '#lib/server/guard.js';

export const consent = form(
	z.object({ oauthQuery: z.string().min(1), decision: z.enum(['allow', 'deny']) }),
	async ({ oauthQuery, decision }) => {
		const { url } = await auth.api.oauth2Consent({
			body: { accept: decision === 'allow', oauth_query: oauthQuery },
			headers: jsonRequestHeaders()
		});

		// better-auth only answers with the client's registered redirect URI or its own error page.
		redirect(303, url, { external: true });
	}
);

export const getConnections = query(() => listConnections(requireUser().id));

export const revoke = form(z.object({ clientId: z.string().min(1) }), async ({ clientId }) => {
	revokeConnection(requireUser().id, clientId);
	await getConnections().refresh();
});
