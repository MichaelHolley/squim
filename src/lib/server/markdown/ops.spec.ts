import { describe, expect, it } from 'vitest';
import { markdownBodyLimit } from '#lib/markdown/schema.js';
import { applyMarkdownOps, markdownHtmlLimit } from './ops.ts';
import { renderDocument } from './render.ts';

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

	it('refuses a short document whose tables expand into an enormous page', () => {
		const alignedTable = 'a|'.repeat(100) + '\n' + ':-:|'.repeat(100) + '\n' + 'x\n'.repeat(700);
		const wideTable = 'a|'.repeat(100) + '\n' + '-|'.repeat(100) + '\n' + 'x\n'.repeat(600) + '\n';
		for (const content of [alignedTable, wideTable.repeat(2)]) {
			const result = applyMarkdownOps('x', [{ op: 'write', content }]);

			expect(result.errors).toMatchObject([
				{ code: 'TOO_LONG', message: expect.stringContaining('characters of HTML') }
			]);
		}
	});

	// markdown-it stops expanding references past its own budget, which these pages rely on.
	it('keeps a page of repeated reference links within the limit', () => {
		for (const url of ['a'.repeat(5_000), '&'.repeat(50_000)]) {
			const content = '[x]'.repeat(16_000) + '\n\n[x]: /' + url;

			expect(applyMarkdownOps('x', [{ op: 'write', content }]).errors).toEqual([]);
			expect(renderDocument(content, 'key').html.length).toBeLessThan(markdownHtmlLimit);
		}
	});
});
