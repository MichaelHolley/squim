import {
	ORIGIN,
	BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID,
	GITHUB_CLIENT_SECRET
} from '$app/env/private';
import { building, dev } from '$app/env';

import { betterAuth } from 'better-auth/minimal';
import { jwt } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { mcp } from '@better-auth/mcp';
import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.js';

export const githubEnabled = Boolean(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET);

// Squim doesn't verify email addresses, so outside local dev accounts come only from social providers.
export const emailPasswordEnabled = dev;

if (!emailPasswordEnabled && !githubEnabled && !building) {
	throw new Error(
		'Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET: production only signs in with GitHub'
	);
}

export const mcpResource = new URL('/mcp', ORIGIN).href;
export const mcpResourceMetadata = new URL('/.well-known/oauth-protected-resource/mcp', ORIGIN)
	.href;
export const diagramsScope = 'diagrams';

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'sqlite' }),
	emailAndPassword: { enabled: emailPasswordEnabled },
	socialProviders: githubEnabled
		? { github: { clientId: GITHUB_CLIENT_ID!, clientSecret: GITHUB_CLIENT_SECRET! } }
		: {},
	// Session JWTs from the jwt plugin's /token are not MCP access tokens; only /oauth2/token issues those.
	disabledPaths: ['/token'],
	plugins: [
		jwt({ disableSettingJwtHeader: true }),
		mcp({
			loginPage: '/sign-in',
			consentPage: '/consent',
			resource: mcpResource,
			// Short-lived because a single machine's JWT can't be revoked; disconnecting it lands when this expires.
			accessTokenExpiresIn: 300,
			scopes: ['openid', 'profile', 'email', 'offline_access', diagramsScope],
			allowDynamicClientRegistration: true,
			allowUnauthenticatedClientRegistration: true,
			clientRegistrationDefaultApplicationType: 'infer'
		}),
		cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});

/** Makes better-auth answer an OAuth continuation as `{ redirect, url }` instead of throwing a redirect, even for no-JS form posts. */
export function jsonRequestHeaders(): Headers {
	const headers = new Headers(getRequestEvent().request.headers);
	headers.set('accept', 'application/json');
	return headers;
}
