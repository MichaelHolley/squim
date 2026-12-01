import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { hasConsent, listConnections, revokeMachine } from '#lib/server/connections.js';
import { db } from '#lib/server/db/index.js';
import { oauthClient, oauthConsent, oauthRefreshToken } from '#lib/server/db/schema.js';
import { createTestUser } from '#lib/server/db/test-users.js';

const day = 86_400_000;
let userId: string;
let clientId: string;

beforeEach(() => {
	userId = createTestUser('machine-owner');
	clientId = `agent-${randomUUID()}`;
	const now = new Date();

	db.insert(oauthClient)
		.values({ id: randomUUID(), clientId, redirectUris: ['http://127.0.0.1/callback'] })
		.run();
	db.insert(oauthConsent)
		.values({
			id: randomUUID(),
			clientId,
			userId,
			scopes: ['diagrams', 'offline_access'],
			createdAt: now,
			updatedAt: now
		})
		.run();
});

function login(
	machineId: string,
	{
		createdAt = new Date(),
		expiresAt = new Date(createdAt.getTime() + 30 * day),
		revoked
	}: { createdAt?: Date; expiresAt?: Date; revoked?: Date } = {}
) {
	db.insert(oauthRefreshToken)
		.values({
			id: randomUUID(),
			token: randomUUID(),
			clientId,
			userId,
			authorizationCodeId: machineId,
			scopes: ['diagrams', 'offline_access'],
			createdAt,
			expiresAt,
			revoked
		})
		.run();
}

function machineIds() {
	return listConnections(userId)
		.find((connection) => connection.clientId === clientId)
		?.machines.map((machine) => machine.id);
}

describe('connections', () => {
	it('lists each live login of one agent as its own machine', () => {
		const earlier = new Date(Date.now() - 2 * day);
		login('laptop', { createdAt: earlier, revoked: new Date(Date.now() - day) });
		login('laptop', { createdAt: new Date(Date.now() - day) });
		login('desktop');
		login('retired', { createdAt: new Date(Date.now() - 40 * day), expiresAt: earlier });

		const [connection] = listConnections(userId);

		expect(connection.machines.map((machine) => machine.id)).toEqual(['desktop', 'laptop']);
		expect(connection.machines[1].connectedAt).toEqual(earlier);
	});

	it('disconnects one machine and leaves the other connected', () => {
		login('laptop');
		login('desktop');

		revokeMachine(createTestUser('stranger'), clientId, 'laptop');
		expect(machineIds()).toEqual(expect.arrayContaining(['laptop', 'desktop']));

		revokeMachine(userId, clientId, 'laptop');
		expect(machineIds()).toEqual(['desktop']);
		expect(hasConsent(userId, clientId)).toBe(true);
	});

	it('drops the consent with the last machine, so its access token stops working at once', () => {
		login('laptop');

		revokeMachine(userId, clientId, 'laptop');

		expect(hasConsent(userId, clientId)).toBe(false);
	});
});
