import { describe, expect, it } from 'vitest';
import { markdownBodyLimit } from '#lib/markdown/schema.js';
import { applyMarkdownOps } from './ops.ts';

describe('applyMarkdownOps', () => {
	it('applies replaces and writes in order, taking the replacement literally', () => {
		const result = applyMarkdownOps('# Title\n\nold text', [
			{ op: 'replace', find: 'old', replace: '$& new' },
			{ op: 'replace', find: 'Title', replace: 'Heading' }
		]);

		expect(result).toEqual({ body: '# Heading\n\n$& new text', errors: [] });
		expect(applyMarkdownOps('a', [{ op: 'write', content: 'b' }]).body).toBe('b');
	});

	it('fails the whole edit when a find matches nothing or more than once', () => {
		const result = applyMarkdownOps('one two two', [
			{ op: 'replace', find: 'one', replace: '1' },
			{ op: 'replace', find: 'three', replace: '3' },
			{ op: 'replace', find: 'two', replace: '2' }
		]);

		expect(result.body).toBeUndefined();
		expect(result.errors).toMatchObject([
			{ code: 'NO_MATCH', id: 'op 2' },
			{ code: 'AMBIGUOUS_MATCH', id: 'op 3', message: expect.stringContaining('2 times') }
		]);
	});

	it('refuses a document over the length limit', () => {
		const result = applyMarkdownOps('x', [
			{ op: 'replace', find: 'x', replace: 'x'.repeat(markdownBodyLimit + 1) }
		]);

		expect(result.errors).toMatchObject([{ code: 'TOO_LONG' }]);
	});

	it('refuses a short document whose reference links or tables expand into an enormous page', () => {
		const wideTable = 'a|'.repeat(100) + '\n' + '-|'.repeat(100) + '\n' + 'x\n'.repeat(600) + '\n';
		for (const content of [
			'[x]'.repeat(16_000) + '\n\n[x]: /' + 'a'.repeat(5_000),
			'[x]'.repeat(16_000) + '\n\n[x]: /' + '&'.repeat(50_000),
			wideTable.repeat(2)
		]) {
			const result = applyMarkdownOps('x', [{ op: 'write', content }]);

			expect(result.errors).toMatchObject([
				{ code: 'TOO_LONG', message: expect.stringContaining('characters of HTML') }
			]);
		}
	});
});
