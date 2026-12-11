import { error } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestHandler } from './$types';
import { getArtifact } from '#lib/server/artifact/access.js';
import { renderSvg } from '#lib/server/diagram/export.js';
import { getSnapshot } from '#lib/server/diagram/store.js';

const revisionSchema = z.coerce.number().int().positive().optional();

export const GET: RequestHandler = ({ params, url, locals: { user } }) => {
	const revision = revisionSchema.safeParse(url.searchParams.get('revision') ?? undefined);
	if (!revision.success) error(400, 'revision must be a positive integer');

	const access = revision.data === undefined ? 'view' : 'history';
	const diagram = getSnapshot(getArtifact(params.id, user?.id, access, 'diagram'), revision.data);
	if (!diagram) {
		if (!user) error(401, 'Sign in to see this diagram');
		error(404, 'Diagram or revision not found');
	}

	return new Response(renderSvg(diagram), {
		headers: {
			'content-type': 'image/svg+xml; charset=utf-8',
			'content-disposition': `attachment; filename="${diagram.key}.svg"`,
			// A shared cache must not keep serving a diagram after it goes private, or one user's revision to another.
			'cache-control': 'private, no-store'
		}
	});
};
