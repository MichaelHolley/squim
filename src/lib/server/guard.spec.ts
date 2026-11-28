import { describe, expect, it } from 'vitest';
import { continuationFrom, returnPathSchema } from './guard.ts';

describe('returnPathSchema', () => {
	it.each(['/', '/abc123', '/consent?client_id=x&scope=a%20b', '/caf%C3%A9', '/connections#top'])(
		'accepts %j',
		(path) => {
			expect(returnPathSchema.safeParse(path).success).toBe(true);
		}
	);

	it.each([
		'https://evil.com',
		'evil.com',
		'//evil.com',
		'/\\evil.com',
		'/\t/evil.com',
		'/\n/evil.com',
		'/\r/evil.com',
		'\t//evil.com'
	])('rejects %j, which a browser resolves off-site', (path) => {
		expect(returnPathSchema.safeParse(path).success).toBe(false);
	});

	it.each(['//[', '//a b', '/　x'])('rejects %j without throwing', (path) => {
		expect(returnPathSchema.safeParse(path).success).toBe(false);
	});
});

describe('continuationFrom', () => {
	it('drops a redirectTo that leaves the origin', () => {
		const url = new URL('https://squim.test/sign-in?redirectTo=%2F%09%2Fevil.com');
		expect(continuationFrom(url)).toEqual({});
	});
});
