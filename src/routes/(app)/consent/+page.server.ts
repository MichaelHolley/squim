import { BETTER_AUTH_SECRET } from '$app/env/private';
import { verifyOAuthQueryParams } from '@better-auth/oauth-provider';
import { error } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { auth } from '#lib/server/auth.js';
import type { PageServerLoad } from './$types';

const scopeDescriptions: Record<string, string> = {
	diagrams: 'Read, create, edit and delete your diagrams and markdown documents',
	openid: 'Confirm who you are',
	profile: 'See your name',
	email: 'See your email address',
	offline_access: 'Stay connected without asking you to sign in again'
};

const httpsUrl = (value: string | undefined | null) =>
	value && URL.canParse(value) && new URL(value).protocol === 'https:' ? new URL(value) : undefined;

export const load: PageServerLoad = async ({ url, request }) => {
	const oauthQuery = url.search.slice(1);
	const clientId = url.searchParams.get('client_id');
	const redirectUri = url.searchParams.get('redirect_uri');

	if (
		!clientId ||
		!redirectUri ||
		!(await verifyOAuthQueryParams(oauthQuery, BETTER_AUTH_SECRET))
	) {
		error(400, 'This authorization link is invalid or has expired. Connect again from your agent.');
	}

	const client = await auth.api
		.getOAuthClientPublic({ query: { client_id: clientId }, headers: request.headers })
		.catch((e) => {
			if (e instanceof APIError) error(404, 'This app is not registered with squim.');
			throw e;
		});

	const redirect = URL.canParse(redirectUri) ? new URL(redirectUri) : undefined;
	const scopes = (url.searchParams.get('scope') ?? '').split(' ').filter(Boolean);

	return {
		oauthQuery,
		clientName: client.client_name ?? clientId,
		clientHost: httpsUrl(clientId)?.host,
		clientUri: httpsUrl(client.client_uri)?.href,
		// Private-use schemes (cursor://…) have no meaningful host, so show the whole URI.
		redirectTarget: redirect?.protocol.startsWith('http') ? redirect.host : redirectUri,
		scopes: scopes.map((scope) => ({ scope, description: scopeDescriptions[scope] ?? scope }))
	};
};
