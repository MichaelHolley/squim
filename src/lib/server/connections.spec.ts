import { expect, it } from 'vitest';
import { auth } from '#lib/server/auth.js';
import { createTestUser } from '#lib/server/db/test-users.js';
import { listConnections } from './connections.ts';

it('lists the scopes better-auth stored with a consent', async () => {
	const userId = createTestUser('alice');
	const { adapter } = await auth.$context;
	const now = new Date();
	await adapter.create({
		model: 'oauthClient',
		data: { clientId: 'agent', name: 'Agent', redirectUris: ['http://127.0.0.1/callback'] }
	});
	await adapter.create({
		model: 'oauthConsent',
		data: {
			clientId: 'agent',
			userId,
			scopes: ['diagrams', 'offline_access'],
			createdAt: now,
			updatedAt: now
		}
	});

	expect(listConnections(userId)).toMatchObject([
		{ name: 'Agent', scopes: ['diagrams', 'offline_access'] }
	]);
});
