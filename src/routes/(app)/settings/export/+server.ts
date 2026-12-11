import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exportArtifacts } from '#lib/server/artifact/export.js';

export const GET: RequestHandler = ({ locals: { user } }) => {
	if (!user) error(401, 'Sign in to export your diagrams and documents');

	const date = new Date().toISOString().slice(0, 10);

	return new Response(exportArtifacts(user.id), {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="squim-${date}.zip"`,
			'cache-control': 'private, no-store'
		}
	});
};
