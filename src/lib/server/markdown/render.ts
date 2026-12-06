import MarkdownIt, { type Env as MarkdownEnv, type Token } from 'markdown-it';

const rel = 'noopener noreferrer nofollow';

const md = new MarkdownIt({ html: false, linkify: true });

const validateLink = md.validateLink.bind(md);
// The default allows data: images, which turn into links below.
md.validateLink = (url) => !/^data:/i.test(url.trim()) && validateLink(url);

const tableCellLimit = 50_000;
const { fn: table, alt: tableAlt } = md.block.ruler.__rules__.find(
	(rule) => rule.name === 'table'
)!;

// markdown-it fills every short row up to the header's width, so a few kilobytes of table can parse into millions of cells.
md.block.ruler.at(
	'table',
	(state, startLine, endLine, silent) => {
		const cells = Number(state.env.tableCells ?? 0);
		if (cells > tableCellLimit) {
			state.env.tablesCut = true;
			return false;
		}

		const before = state.tokens.length;
		const found = table(state, startLine, endLine, silent);
		state.env.tableCells = cells + (state.tokens.length - before) / 3;
		return found;
	},
	// at() resets the rule's alt chains, and without them a table can't directly follow a paragraph.
	{ alt: [...tableAlt] }
);

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
	if (env?.preview) return '';
	tokens[idx].attrSet('rel', rel);
	return self.renderToken(tokens, idx, options);
};

md.renderer.rules.link_close = (tokens, idx, options, env, self) =>
	env?.preview ? '' : self.renderToken(tokens, idx, options);

// A remote image would be fetched the moment anyone views the document, telling its host who read it.
md.renderer.rules.image = (tokens, idx, options, env, self) => {
	const src = String(tokens[idx].attrGet('src') ?? '');
	const alt = self.renderInlineAsText(tokens[idx].children ?? [], options, env);
	if (env?.preview) return md.utils.escapeHtml(alt);
	return `<a href="${md.utils.escapeHtml(src)}" rel="${rel}">${md.utils.escapeHtml(alt || src)}</a>`;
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

/** An upper bound on the HTML that link and image attributes add: a reference link repeats its URL and title at every use, escaping grows each up to sixfold, and an image without alt text shows its URL twice. */
function linkHtmlBound(tokens: Token[]): number {
	let chars = 0;
	for (const block of tokens) {
		for (const token of block.children ?? []) {
			if (token.type !== 'link_open' && token.type !== 'image') continue;
			const uses = token.type === 'image' ? 2 : 1;
			for (const [, value] of token.attrs ?? []) chars += String(value).length * 6 * uses;
		}
	}
	return chars;
}

/** Whether `body` renders to at most `limit` characters of HTML. Rendering thousands of uses of a long escaped URL is itself the cost to avoid, so it renders only once its links and tables are known to fit. */
export function rendersWithin(body: string, limit: number): boolean {
	const env: MarkdownEnv = {};
	const tokens = md.parse(body, env);
	if (env.tablesCut || linkHtmlBound(tokens) > limit) return false;
	return md.renderer.render(tokens, md.options, env).length <= limit;
}

export function renderMarkdown(body: string): string {
	return md.render(body);
}

/** Renders links as their text, since the overview card around a preview is itself a link and a link inside a link breaks the page's markup. */
export function renderPreview(body: string): string {
	return md.render(body, { preview: true });
}

export function renderDocument(body: string, key: string): { title: string; html: string } {
	const tokens = md.parse(body, {});
	return { title: titleIn(tokens) || key, html: md.renderer.render(tokens, md.options, {}) };
}
