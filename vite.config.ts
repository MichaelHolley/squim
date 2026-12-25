import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import icons from 'unplugin-icons/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
				experimental: { async: true }
			},

			adapter: adapter(),
			// hooks.server.ts runs this check itself, so OAuth clients can reach the token endpoint.
			csrf: { trustedOrigins: ['*'] },
			experimental: { remoteFunctions: true }
		}),
		icons({ compiler: 'svelte' })
	],
	test: {
		expect: { requireAssertions: true },
		include: ['src/**/*.spec.ts'],
		setupFiles: ['src/lib/server/db/test-setup.ts']
	}
});
