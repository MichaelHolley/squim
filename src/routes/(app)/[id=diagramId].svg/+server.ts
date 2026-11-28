import { error } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestHandler } from './$types';
import { renderSvg } from '#lib/server/diagram/export.js';
import { getDiagram, getSnapshot } from '#lib/server/diagram/store.js';
import { requireUser } from '#lib/server/guard.js';

const revisionSchema = z.coerce.number().int().positive().optional();

export const GET: RequestHandler = ({ params, url }) => {
	const user = requireUser();

	const revision = revisionSchema.safeParse(url.searchParams.get('revision') ?? undefined);
	if (!revision.success) error(400, 'revision must be a positive integer');

	const diagram = getSnapshot(getDiagram(params.id, user.id), revision.data);
	if (!diagram) error(404, 'Diagram or revision not found');

	return new Response(renderSvg(diagram), {
		headers: {
			'content-type': 'image/svg+xml; charset=utf-8',
			'content-disposition': `attachment; filename="${diagram.key}.svg"`
		}
	});
};
