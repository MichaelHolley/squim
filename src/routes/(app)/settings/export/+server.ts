import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exportDiagrams } from '#lib/server/diagram/export.js';

export const GET: RequestHandler = ({ locals: { user } }) => {
	if (!user) error(401, 'Sign in to export your diagrams');

	const date = new Date().toISOString().slice(0, 10);

	return new Response(exportDiagrams(user.id), {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="squim-diagrams-${date}.zip"`,
			'cache-control': 'private, no-store'
		}
	});
};
