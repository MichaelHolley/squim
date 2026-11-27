import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

const optional = z
	.string()
	.optional()
	.transform((value) => value || undefined);

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'The database connection string.',
		schema: z.string().min(1)
	},
	ORIGIN: {
		description: 'The app origin (base URL), e.g. `http://localhost:5173`.',
		schema: z.url()
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret used to sign tokens. For production use 32 characters generated with high entropy. See [Better Auth installation](https://www.better-auth.com/docs/installation).',
		schema: z.string().min(32)
	},
	GITHUB_CLIENT_ID: {
		description:
			'GitHub OAuth client ID. GitHub sign-in is enabled only when both GitHub variables are set. See [Better Auth GitHub provider](https://www.better-auth.com/docs/authentication/github).',
		schema: optional
	},
	GITHUB_CLIENT_SECRET: {
		description:
			'GitHub OAuth client secret. See [Better Auth GitHub provider](https://www.better-auth.com/docs/authentication/github).',
		schema: optional
	}
});
