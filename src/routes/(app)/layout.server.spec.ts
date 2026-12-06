import type { User } from 'better-auth';
import { beforeAll, describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { createTestUser } from '#lib/server/db/test-users.js';
import { setVisibility } from '#lib/server/artifact/access.js';
import { createDiagram } from '#lib/server/diagram/store.js';
import { load } from './+layout.server.ts';

let alice: string;
let shownId: string;
let hiddenId: string;

async function create(key: string) {
	const scene = sceneSchema.parse({ title: key, nodes: [{ id: 'a', label: 'A' }] });
	const result = await createDiagram(alice, key, 'init', scene);
	if (result.status === 'error') throw new Error(result.message);
	return result.artifact.id;
}

beforeAll(async () => {
	alice = createTestUser('alice');
	shownId = await create('layout-shown');
	hiddenId = await create('layout-hidden');
	setVisibility(shownId, alice, true);
});

function open(id: string | undefined, userId?: string) {
	const headers: Record<string, string> = {};
	const event = {
		locals: { user: userId ? ({ id: userId } as User) : undefined },
		params: id ? { id } : {},
		url: new URL(`http://squim.test/${id ?? ''}`),
		setHeaders: (set: Record<string, string>) => Object.assign(headers, set)
	} as unknown as Parameters<typeof load>[0];
	try {
		load(event);
		return { headers, redirect: undefined };
	} catch (thrown) {
		return { headers, redirect: thrown as { status: number; location: string } };
	}
}

describe('(app) layout', () => {
	it('lets a signed-out visitor open a public diagram, and no other page', () => {
		expect(open(shownId).redirect).toBeUndefined();
		expect(open(undefined).redirect?.status).toBe(303);
	});

	it('sends a signed-out visitor to the same sign-in whether a private diagram exists or not', () => {
		const hidden = open(hiddenId).redirect;
		const missing = open('nosuchdiagrm').redirect;

		expect(hidden?.status).toBe(303);
		expect(hidden?.location).toBe(`/sign-in?redirectTo=%2F${hiddenId}`);
		expect(missing?.location).toBe('/sign-in?redirectTo=%2Fnosuchdiagrm');
	});

	it('keeps every page out of shared caches', () => {
		for (const visit of [open(shownId), open(hiddenId), open(hiddenId, alice)]) {
			expect(visit.headers['cache-control']).toBe('private, no-store');
		}
	});
});
