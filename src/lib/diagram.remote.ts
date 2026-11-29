import { error } from '@sveltejs/kit';
import { command, getRequestEvent, query } from '$app/server';
import { z } from 'zod';
import { diagramIdSchema } from '#lib/diagram/schema.js';
import { getUser, requireUser } from '#lib/server/guard.js';
import {
	deleteDiagram,
	listSummaries,
	setVisibility,
	viewDiagram,
	watchChanges
} from '#lib/server/diagram/store.js';

export const watchDiagram = query.live(diagramIdSchema, async function* (id) {
	const userId = getUser()?.id;
	const { signal } = getRequestEvent().request;

	yield* watchChanges({ id }, signal, () => viewDiagram(id, userId));
});

export const watchDiagrams = query.live(async function* () {
	const user = requireUser();
	const { signal } = getRequestEvent().request;

	yield* watchChanges({ ownerId: user.id }, signal, () => listSummaries(user.id));
});

export const removeDiagram = command(diagramIdSchema, (id) => {
	if (!deleteDiagram(id, requireUser().id)) error(404, 'Diagram not found');
});

export const changeVisibility = command(
	z.object({ id: diagramIdSchema, public: z.boolean() }),
	({ id, public: isPublic }) => {
		if (!setVisibility(id, requireUser().id, isPublic)) error(404, 'Diagram not found');
	}
);
