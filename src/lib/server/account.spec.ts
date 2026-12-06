import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { artifact, diagramRevision, session, user } from '#lib/server/db/schema.js';
import { createTestUser, emailOf } from '#lib/server/db/test-users.js';
import { addEditor, getArtifact, nextChange, setVisibility } from '#lib/server/artifact/access.js';
import { createDiagram, viewDiagram } from '#lib/server/diagram/store.js';
import { createMarkdown, getMarkdownRevision } from '#lib/server/markdown/store.js';
import { deleteAccount } from './account.ts';

const scene = sceneSchema.parse({ title: 'Doc', nodes: [{ id: 'a', label: 'A' }] });

async function create(owner: string, key: string) {
	const result = await createDiagram(owner, key, 'init', scene);
	if (result.status === 'error') throw new Error(result.message);
	return result.artifact;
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
		expect(
			db.select().from(diagramRevision).where(eq(diagramRevision.artifactId, own.id)).all()
		).toEqual([]);
		expect(
			db.select().from(diagramRevision).where(eq(diagramRevision.artifactId, other.id)).all()
		).toHaveLength(1);
	});

	it('tells open pages of a public diagram that it is gone', async () => {
		const alice = createTestUser('alice');
		const shown = await create(alice, 'shown');
		setVisibility(shown.id, alice, true);

		const changed = nextChange({ id: shown.id });
		deleteAccount(alice);

		expect(await changed).toMatchObject({ id: shown.id });
	});

	it('passes a shared diagram to the editor added first, keeping its id, revisions and visibility', async () => {
		const alice = createTestUser('alice');
		const bob = createTestUser('bob');
		const carol = createTestUser('carol');
		const shared = await create(alice, 'payments');
		setVisibility(shared.id, alice, true);
		addEditor(shared.id, alice, emailOf(bob));
		addEditor(shared.id, alice, emailOf(carol));
		const changed = nextChange({ userId: bob });

		deleteAccount(alice);

		await expect(changed).resolves.toMatchObject({ id: shared.id });
		expect(getArtifact(shared.id, bob, 'delete')).toMatchObject({ key: 'payments', public: true });
		expect(viewDiagram(shared.id, carol)).toMatchObject({
			canDelete: false,
			owner: { id: bob },
			editors: [{ id: carol }]
		});
		expect(
			db.select().from(diagramRevision).where(eq(diagramRevision.artifactId, shared.id)).all()
		).toHaveLength(1);
	});

	it('suffixes the key when the new owner already uses it', async () => {
		const alice = createTestUser('alice');
		const bob = createTestUser('bob');
		const shared = await create(alice, 'payments');
		await create(bob, 'payments');
		await create(bob, 'payments-2');
		addEditor(shared.id, alice, emailOf(bob));

		deleteAccount(alice);

		expect(getArtifact(shared.id, bob, 'delete')?.key).toBe('payments-3');
	});

	it("drops a deleted editor from others' diagrams and tells their open pages", async () => {
		const alice = createTestUser('alice');
		const bob = createTestUser('bob');
		const shared = await create(alice, 'team');
		addEditor(shared.id, alice, emailOf(bob));
		const changed = nextChange({ id: shared.id });

		deleteAccount(bob);

		await expect(changed).resolves.toMatchObject({ id: shared.id });
		expect(viewDiagram(shared.id, alice)).toMatchObject({ editors: [] });
	});

	it('passes a shared document on like a diagram, suffixing only a key the heir uses for a document', async () => {
		const alice = createTestUser('alice');
		const bob = createTestUser('bob');
		const shared = createMarkdown(alice, 'payments', 'init', '# Shared');
		const alone = createMarkdown(alice, 'notes', 'init', '# Alone');
		if (shared.status === 'error' || alone.status === 'error') throw new Error('not created');
		await create(bob, 'payments');
		addEditor(shared.artifact.id, alice, emailOf(bob));

		deleteAccount(alice);

		expect(getArtifact(shared.artifact.id, bob, 'delete')).toMatchObject({ key: 'payments' });
		expect(getMarkdownRevision(shared.artifact)?.body).toBe('# Shared');
		expect(db.select().from(artifact).where(eq(artifact.id, alone.artifact.id)).all()).toEqual([]);
	});
});
