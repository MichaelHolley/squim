import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: false, building: false, browser: false }));
vi.mock('$app/env/private', async (importOriginal) => ({
	...(await importOriginal<object>()),
	GITHUB_CLIENT_ID: 'client-id',
	GITHUB_CLIENT_SECRET: 'client-secret'
}));

describe('auth in production', () => {
	it('refuses email sign-up, since squim does not verify email addresses', async () => {
		const { auth } = await import('./auth.ts');

		await expect(
			auth.api.signUpEmail({
				body: { name: 'Mallory', email: 'victim@example.com', password: 'correct-horse' }
			})
		).rejects.toMatchObject({ body: { code: 'EMAIL_PASSWORD_SIGN_UP_DISABLED' } });
	});
});
