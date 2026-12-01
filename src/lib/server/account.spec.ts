import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { revision, session, user } from '#lib/server/db/schema.js';
import { createTestUser } from '#lib/server/db/test-users.js';
import { createDiagram, nextChange, setVisibility } from '#lib/server/diagram/store.js';
import { deleteAccount } from './account.ts';

const scene = sceneSchema.parse({ title: 'Doc', nodes: [{ id: 'a', label: 'A' }] });

async function create(owner: string, key: string) {
	const result = await createDiagram(owner, key, 'init', scene);
	if (result.status === 'error') throw new Error(result.message);
	return result.diagram;
}

describe('deleteAccount', () => {
	it("removes the user with their diagrams, revisions and sessions, and leaves others' alone", async () => {
		const alice = createTestUser('alice');
		const bob = createTestUser('bob');
		const own = await create(alice, 'mine');
		const other = await create(bob, 'mine');
		db.insert(session)
			.values({
				id: randomUUID(),
				token: randomUUID(),
				userId: alice,
				expiresAt: new Date(Date.now() + 60_000),
				updatedAt: new Date()
			})
			.run();

		deleteAccount(alice);

		expect(db.select().from(user).where(eq(user.id, alice)).all()).toEqual([]);
		expect(db.select().from(session).where(eq(session.userId, alice)).all()).toEqual([]);
		expect(db.select().from(revision).where(eq(revision.diagramId, own.id)).all()).toEqual([]);
		expect(db.select().from(revision).where(eq(revision.diagramId, other.id)).all()).toHaveLength(
			1
		);
	});

	it('tells open pages of a public diagram that it is gone', async () => {
		const alice = createTestUser('alice');
		const shown = await create(alice, 'shown');
		setVisibility(shown.id, alice, true);

		const changed = nextChange({ id: shown.id });
		deleteAccount(alice);

		expect(await changed).toMatchObject({ id: shown.id });
	});
});
