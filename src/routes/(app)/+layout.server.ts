import { redirect } from '@sveltejs/kit';
import { getDiagram } from '#lib/server/diagram/store.js';
import { signInPath } from '#lib/server/guard.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, params, url }) => {
	if (locals.user) return;
	if ('id' in params && params.id && getDiagram(params.id, undefined, 'view')) return;

	redirect(303, signInPath(url));
};
