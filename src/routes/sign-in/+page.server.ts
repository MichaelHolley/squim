import { authPageData } from '#lib/server/guard.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = authPageData;
