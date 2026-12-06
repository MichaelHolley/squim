import { redirect } from '@sveltejs/kit';
import { getArtifact } from '#lib/server/artifact/access.js';
import { signInPath } from '#lib/server/guard.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, params, setHeaders, url }) => {
	// Pages render artifacts into the HTML, which a shared cache must not keep serving after it goes private.
	setHeaders({ 'cache-control': 'private, no-store' });
	if (locals.user) return;
	if ('id' in params && params.id && getArtifact(params.id, undefined, 'view')) return;

	redirect(303, signInPath(url));
};
