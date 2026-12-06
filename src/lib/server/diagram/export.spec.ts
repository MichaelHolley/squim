import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { sceneSchema } from '#lib/diagram/schema.js';
import { createTestUser, emailOf } from '#lib/server/db/test-users.js';
import { exportDiagrams } from './export.ts';
import { addEditor } from '#lib/server/artifact/access.js';
import { commitRevision, createDiagram } from './store.ts';

const scene = (label: string) => sceneSchema.parse({ title: 'Doc', nodes: [{ id: 'a', label }] });

async function create(owner: string, key: string, label: string) {
	const result = await createDiagram(owner, key, 'init', scene(label));
	if (result.status === 'error') throw new Error(result.message);
	return result.artifact;
}

describe('exportDiagrams', () => {
	it('holds the latest revision of each diagram the user owns or edits, as SVG and JSON', async () => {
		const alice = createTestUser('alice');
		const bob = createTestUser('bob');
		const edited = await create(alice, 'edited', 'Old');
		await commitRevision(edited, alice, 1, 'rename', scene('New'));
		await create(alice, 'untouched', 'Kept');
		await create(bob, 'foreign', 'Bobs');
		const shared = await create(bob, 'shared', 'Shared');
		addEditor(shared.id, bob, emailOf(alice));

		const files = unzipSync(exportDiagrams(alice));

		expect(Object.keys(files).sort()).toEqual([
			'edited.json',
			'edited.svg',
			'shared.json',
			'shared.svg',
			'untouched.json',
			'untouched.svg'
		]);
		expect(strFromU8(files['edited.svg'])).toContain('New');
		expect(JSON.parse(strFromU8(files['edited.json']))).toMatchObject({
			id: edited.id,
			key: 'edited',
			revision: 2,
			scene: { nodes: [{ label: 'New' }] }
		});
	});

	it('keeps diagrams whose keys differ only in case apart', async () => {
		const alice = createTestUser('alice');
		const upper = await create(alice, 'API', 'Upper');
		const lower = await create(alice, 'api', 'Lower');

		const names = Object.keys(unzipSync(exportDiagrams(alice))).map((name) => name.toLowerCase());

		expect(new Set(names).size).toBe(4);
		expect(names).toContain(`api-${upper.id}.svg`.toLowerCase());
		expect(names).toContain(`api-${lower.id}.json`.toLowerCase());
	});
});
