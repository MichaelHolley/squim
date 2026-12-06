import { error, invalid } from '@sveltejs/kit';
import { command, form, getRequestEvent, query } from '$app/server';
import { z } from 'zod';
import { artifactIdSchema } from '#lib/artifact/schema.js';
import { getUser, requireUser } from '#lib/server/guard.js';
import {
	addEditor,
	deleteArtifact,
	removeEditor,
	setVisibility,
	watchChanges
} from '#lib/server/artifact/access.js';
import { diagramSummaries, viewDiagram, viewRevision } from '#lib/server/diagram/store.js';

export const watchDiagram = query.live(artifactIdSchema, async function* (id) {
	const userId = getUser()?.id;
	const { signal } = getRequestEvent().request;

	yield* watchChanges({ id }, signal, () => viewDiagram(id, userId));
});

export const getRevision = query(
	z.object({ id: artifactIdSchema, n: z.number().int().positive() }),
	({ id, n }) => viewRevision(id, requireUser().id, n) ?? error(404, 'Revision not found')
);

export const watchDiagrams = query.live(async function* () {
	const user = requireUser();
	const { signal } = getRequestEvent().request;

	yield* watchChanges({ userId: user.id }, signal, () => diagramSummaries(user.id));
});

export const removeDiagram = command(artifactIdSchema, (id) => {
	if (!deleteArtifact(id, requireUser().id)) error(404, 'Diagram not found');
});

export const changeVisibility = command(
	z.object({ id: artifactIdSchema, public: z.boolean() }),
	({ id, public: isPublic }) => {
		if (!setVisibility(id, requireUser().id, isPublic)) error(404, 'Diagram not found');
	}
);

export const shareDiagram = form(
	z.object({ id: artifactIdSchema, email: z.email('Enter a valid email address') }),
	({ id, email }, issue) => {
		const result = addEditor(id, requireUser().id, email);
		if (result === 'NOT_FOUND') error(404, 'Diagram not found');
		if (result === 'NO_ACCOUNT') invalid(issue.email('No squim account uses this email'));
	}
);

export const unshareDiagram = command(
	z.object({ id: artifactIdSchema, userId: z.string().min(1) }),
	({ id, userId }) => {
		if (!removeEditor(id, requireUser().id, userId)) error(404, 'Diagram not found');
	}
);
