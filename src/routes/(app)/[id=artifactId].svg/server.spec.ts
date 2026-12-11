import type { User } from 'better-auth';
import { beforeAll, describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { createTestUser } from '#lib/server/db/test-users.js';
import { setVisibility } from '#lib/server/artifact/access.js';
import { commitRevision, createDiagram } from '#lib/server/diagram/store.js';
import { GET } from './+server.ts';

const scene = (label: string) => sceneSchema.parse({ title: 'Doc', nodes: [{ id: 'a', label }] });

let alice: string;
let bob: string;
let shownId: string;
let hiddenId: string;

async function create(key: string) {
	const result = await createDiagram(alice, key, 'init', scene('V1'));
	if (result.status === 'error') throw new Error(result.message);
	await commitRevision(result.artifact, alice, 1, 'edit', scene('V2'));
	return result.artifact.id;
}

beforeAll(async () => {
	alice = createTestUser('alice');
	bob = createTestUser('bob');
	shownId = await create('svg-shown');
	hiddenId = await create('svg-hidden');
	setVisibility(shownId, alice, true);
});

function download(id: string, userId?: string, revision?: number) {
	const url = new URL(`http://squim.test/${id}.svg${revision ? `?revision=${revision}` : ''}`);
	const locals = { user: userId ? ({ id: userId } as User) : undefined };
	try {
		return GET({ params: { id }, url, locals } as Parameters<typeof GET>[0]) as Response;
	} catch (thrown) {
		return thrown as { status: number };
	}
}

describe('GET /[id].svg', () => {
	it('serves the latest revision of a public diagram to anyone, uncached', async () => {
		for (const viewer of [undefined, bob, alice]) {
			const response = download(shownId, viewer) as Response;

			expect(response.status).toBe(200);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			expect(await response.text()).toContain('V2');
		}
	});

	it('serves earlier revisions only to the owner, even when the diagram is public', async () => {
		const owner = download(shownId, alice, 1) as Response;

		expect(owner.status).toBe(200);
		expect(await owner.text()).toContain('V1');
		expect(download(shownId, bob, 1).status).toBe(404);
		expect(download(shownId, undefined, 1).status).toBe(401);
	});

	it('asks a signed-out visitor to sign in whether a private diagram exists or not', () => {
		expect(download(hiddenId).status).toBe(401);
		expect(download('nosuchdiagrm').status).toBe(401);
		expect(download(hiddenId, bob).status).toBe(404);
	});
});
