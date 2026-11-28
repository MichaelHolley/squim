import { error } from '@sveltejs/kit';
import { command, getRequestEvent, query } from '$app/server';
import { diagramIdSchema } from '#lib/diagram/schema.js';
import { requireUser } from '#lib/server/guard.js';
import {
	deleteDiagram,
	getDiagram,
	getSnapshot,
	listSummaries,
	nextChange
} from '#lib/server/diagram/store.js';

export const watchDiagram = query.live(diagramIdSchema, async function* (id) {
	const user = requireUser();
	const { signal } = getRequestEvent().request;
	const snapshot = () => getSnapshot(getDiagram(id, user.id));

	// Listen before yielding: SvelteKit resumes the generator only once the client took the value, and a change in between would be lost.
	while (!signal.aborted) {
		const changed = nextChange({ id }, signal);
		yield snapshot();
		await changed;
	}
});

export const watchDiagrams = query.live(async function* () {
	const user = requireUser();
	const { signal } = getRequestEvent().request;

	while (!signal.aborted) {
		const changed = nextChange({ ownerId: user.id }, signal);
		yield listSummaries(user.id);
		await changed;
	}
});

export const removeDiagram = command(diagramIdSchema, (id) => {
	if (!deleteDiagram(id, requireUser().id)) error(404, 'Diagram not found');
});
