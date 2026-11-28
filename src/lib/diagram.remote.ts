import { error } from '@sveltejs/kit';
import { command, getRequestEvent, query } from '$app/server';
import { diagramIdSchema } from '#lib/diagram/schema.js';
import { requireUser } from '#lib/server/guard.js';
import {
	deleteDiagram,
	getDiagram,
	getSnapshot,
	listSummaries,
	watchChanges
} from '#lib/server/diagram/store.js';

export const watchDiagram = query.live(diagramIdSchema, async function* (id) {
	const user = requireUser();
	const { signal } = getRequestEvent().request;

	yield* watchChanges({ id }, signal, () => getSnapshot(getDiagram(id, user.id)));
});

export const watchDiagrams = query.live(async function* () {
	const user = requireUser();
	const { signal } = getRequestEvent().request;

	yield* watchChanges({ ownerId: user.id }, signal, () => listSummaries(user.id));
});

export const removeDiagram = command(diagramIdSchema, (id) => {
	if (!deleteDiagram(id, requireUser().id)) error(404, 'Diagram not found');
});
