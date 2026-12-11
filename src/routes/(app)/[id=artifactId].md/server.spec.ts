import type { User } from 'better-auth';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestUser, emailOf } from '#lib/server/db/test-users.js';
import { addEditor, setVisibility } from '#lib/server/artifact/access.js';
import { commitMarkdown, createMarkdown } from '#lib/server/markdown/store.js';
import { GET } from './+server.ts';

let alice: string;
let bob: string;
let carol: string;
let shownId: string;
let hiddenId: string;

function create(key: string) {
	const result = createMarkdown(alice, key, 'init', '# V1');
	if (result.status === 'error') throw new Error(result.message);
	commitMarkdown(result.artifact, alice, 1, 'edit', '# V2');
	return result.artifact.id;
}

beforeAll(() => {
	alice = createTestUser('alice');
	bob = createTestUser('bob');
	carol = createTestUser('carol');
	shownId = create('md-shown');
	hiddenId = create('md-hidden');
	setVisibility(shownId, alice, true);
	addEditor(hiddenId, alice, emailOf(carol));
});

function download(id: string, userId?: string, revision?: number) {
	const url = new URL(`http://squim.test/${id}.md${revision ? `?revision=${revision}` : ''}`);
	const locals = { user: userId ? ({ id: userId } as User) : undefined };
	try {
		return GET({ params: { id }, url, locals } as Parameters<typeof GET>[0]) as Response;
	} catch (thrown) {
		return thrown as { status: number };
	}
}

describe('GET /[id].md', () => {
	it('serves the latest body of a public document to anyone, as an uncached attachment', async () => {
		for (const viewer of [undefined, bob]) {
			const response = download(shownId, viewer) as Response;

			expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
			expect(response.headers.get('content-disposition')).toBe(
				'attachment; filename="md-shown.md"'
			);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
			expect(await response.text()).toBe('# V2');
		}
	});

	it('serves earlier revisions only to the owner and editors', async () => {
		expect(await (download(hiddenId, carol, 1) as Response).text()).toBe('# V1');
		expect(download(shownId, bob, 1).status).toBe(404);
		expect(download(shownId, undefined, 1).status).toBe(401);
	});

	it('asks a signed-out visitor to sign in whether a private document exists or not', () => {
		expect(download(hiddenId).status).toBe(401);
		expect(download('nosuchdocumt').status).toBe(401);
		expect(download(hiddenId, bob).status).toBe(404);
	});
});
