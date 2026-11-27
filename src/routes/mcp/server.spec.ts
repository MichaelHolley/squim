import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { auth, mcpResource } from '#lib/server/auth.js';
import { revokeConnection } from '#lib/server/connections.js';
import { db } from '#lib/server/db/index.js';
import { oauthClient, oauthConsent } from '#lib/server/db/schema.js';
import { createTestUser } from '#lib/server/db/test-users.js';
import { POST } from './+server.ts';

const clientId = 'test-agent';
let userId: string;

beforeAll(() => {
	userId = createTestUser('agent-owner');
	const now = new Date();
	db.insert(oauthClient)
		.values({ id: randomUUID(), clientId, redirectUris: ['http://127.0.0.1/callback'] })
		.run();
	db.insert(oauthConsent)
		.values({
			id: randomUUID(),
			clientId,
			userId,
			scopes: ['diagrams'],
			createdAt: now,
			updatedAt: now
		})
		.run();
});

async function accessToken(claims: Record<string, unknown> = {}) {
	const { baseURL: iss } = await auth.$context;
	const { token } = await auth.api.signJWT({
		body: {
			payload: { iss, sub: userId, azp: clientId, aud: mcpResource, scope: 'diagrams', ...claims }
		}
	});
	return token;
}

function listTools(token?: string) {
	const request = new Request(mcpResource, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			...(token && { authorization: `Bearer ${token}` })
		},
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
	});
	return POST({ request } as Parameters<typeof POST>[0]);
}

describe('/mcp', () => {
	it('challenges a request without a token so clients can discover the authorization server', async () => {
		const response = await listTools();

		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toContain('resource_metadata=');
	});

	it('rejects a token issued for another resource', async () => {
		const response = await listTools(await accessToken({ aud: 'http://localhost:9999/mcp' }));

		expect(response.status).toBe(401);
	});

	it('serves a token bound to /mcp until the user disconnects that agent', async () => {
		const token = await accessToken();

		const connected = await listTools(token);
		revokeConnection(userId, clientId);
		const revoked = await listTools(token);

		expect(connected.status).toBe(200);
		expect(revoked.status).toBe(401);
		expect(revoked.headers.get('www-authenticate')).toContain('resource_metadata=');
	});
});
