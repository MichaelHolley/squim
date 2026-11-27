import { redirect } from '@sveltejs/kit';
import { signInPath } from '#lib/server/guard.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => {
	if (!locals.user) redirect(303, signInPath(url));
};
