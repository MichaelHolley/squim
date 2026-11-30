import { describe, expect, it } from 'vitest';
import { isCrossSiteFormSubmission } from './csrf.ts';

const origin = 'https://squim.example';

function post(path: string, headers: Record<string, string>) {
	const url = new URL(path, origin);
	return isCrossSiteFormSubmission(new Request(url, { method: 'POST', headers }), url);
}

const form = { 'content-type': 'application/x-www-form-urlencoded' };

describe('isCrossSiteFormSubmission', () => {
	it('lets OAuth clients exchange codes without an Origin header', () => {
		for (const endpoint of ['token', 'revoke', 'introspect']) {
			expect(post(`/api/auth/oauth2/${endpoint}`, form)).toBe(false);
		}
	});

	it('forbids form posts from another origin or none', () => {
		expect(post('/api/auth/oauth2/consent', form)).toBe(true);
		expect(post('/sign-in', { ...form, origin: 'https://evil.example' })).toBe(true);
		expect(post('/sign-in', { 'content-type': 'multipart/form-data; boundary=x' })).toBe(true);
		expect(post('/sign-in', {})).toBe(true);
	});

	it('allows same-origin form posts and non-form bodies', () => {
		expect(post('/sign-in', { ...form, origin })).toBe(false);
		expect(post('/api/auth/oauth2/register', { 'content-type': 'application/json' })).toBe(false);
	});
});
