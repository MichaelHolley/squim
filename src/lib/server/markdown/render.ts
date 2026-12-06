import MarkdownIt, { type Token } from 'markdown-it';

const rel = 'noopener noreferrer nofollow';

const md = new MarkdownIt({ html: false, linkify: true });

const validateLink = md.validateLink.bind(md);
// The default allows data: images, which turn into links below.
md.validateLink = (url) => !/^data:/i.test(url.trim()) && validateLink(url);

md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
	tokens[idx].attrSet('rel', rel);
	return self.renderToken(tokens, idx, options);
};

// A remote image would be fetched the moment anyone views the document, telling its host who read it.
md.renderer.rules.image = (tokens, idx, options, env, self) => {
	const src = String(tokens[idx].attrGet('src') ?? '');
	const alt = self.renderInlineAsText(tokens[idx].children ?? [], options, env) || src;
	return `<a href="${md.utils.escapeHtml(src)}" rel="${rel}">${md.utils.escapeHtml(alt)}</a>`;
};

function titleIn(tokens: Token[]): string {
	const at = tokens.findIndex((t) => t.type === 'heading_open' && t.tag === 'h1');
	const inline = tokens[at + 1];
	if (at < 0 || !inline) return '';

	return md.renderer.renderInlineAsText(inline.children ?? [], md.options, {}).trim();
}

/** The first `# heading` as plain text, or the key when there is none. */
export function titleOf(body: string, key: string): string {
	return titleIn(md.parse(body, {})) || key;
}

export function renderMarkdown(body: string): string {
	return md.render(body);
}

export function renderDocument(body: string, key: string): { title: string; html: string } {
	const tokens = md.parse(body, {});
	return { title: titleIn(tokens) || key, html: md.renderer.render(tokens, md.options, {}) };
}
