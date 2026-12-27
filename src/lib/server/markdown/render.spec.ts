import { describe, expect, it } from 'vitest';
import { renderDocument, renderPreview } from './render.ts';

const htmlOf = (body: string) => renderDocument(body, 'key').html;

describe('renderDocument', () => {
	it('escapes raw HTML', () => {
		const html = htmlOf('<script>alert(1)</script>\n\nhi <img src=x onerror=alert(1)>');

		expect(html).not.toContain('<script');
		expect(html).not.toContain('<img');
		expect(html).toContain('&lt;script&gt;');
	});

	it('drops script and data links, and marks the rest nofollow', () => {
		const html = htmlOf('[a](javascript:alert(1)) [b](data:text/html,x) [c](https://example.com)');

		expect(html).not.toMatch(/href="(javascript|data):/);
		expect(html).toContain(
			'<a href="https://example.com" rel="noopener noreferrer nofollow">c</a>'
		);
	});

	it('renders a table directly after a paragraph', () => {
		const html = htmlOf('Results:\n| a | b |\n|---|---|\n| 1 | 2 |');

		expect(html).toContain('<p>Results:</p>\n<table>');
	});

	it('renders an image as a link to it, never as an image', () => {
		const html = htmlOf('![a "chart"](https://tracker.example/pixel.png)');

		expect(html).not.toContain('<img');
		expect(html).toContain(
			'<a href="https://tracker.example/pixel.png" rel="noopener noreferrer nofollow">a &quot;chart&quot;</a>'
		);
	});
});

describe('renderPreview', () => {
	it('renders links, bare URLs and images as their text, since its card is a link', () => {
		const html = renderPreview(
			'[a](https://a.example) https://b.example ![c](https://c.example) ![](https://d.example)'
		);

		expect(html).not.toContain('<a');
		expect(html).not.toContain('d.example');
		expect(html).toContain('a https://b.example c');
	});
});
