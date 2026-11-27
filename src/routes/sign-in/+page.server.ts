import { redirect } from '@sveltejs/kit';
import { githubEnabled } from '#lib/server/auth.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/d');
	return { githubEnabled };
};
