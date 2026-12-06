import { error } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestHandler } from './$types';
import { getArtifact } from '#lib/server/artifact/access.js';
import { getMarkdownRevision } from '#lib/server/markdown/store.js';

const revisionSchema = z.coerce.number().int().positive().optional();

export const GET: RequestHandler = ({ params, url, locals: { user } }) => {
	const revision = revisionSchema.safeParse(url.searchParams.get('revision') ?? undefined);
	if (!revision.success) error(400, 'revision must be a positive integer');

	const access = revision.data === undefined ? 'view' : 'history';
	const target = getArtifact(params.id, user?.id, access, 'markdown');
	const found = target && getMarkdownRevision(target, revision.data);
	if (!target || !found) {
		if (!user) error(401, 'Sign in to see this document');
		error(404, 'Document or revision not found');
	}

	return new Response(found.body, {
		headers: {
			'content-type': 'text/markdown; charset=utf-8',
			'content-disposition': `attachment; filename="${target.key}.md"`,
			// A shared cache must not keep serving a document after it goes private, or one user's revision to another.
			'cache-control': 'private, no-store'
		}
	});
};
