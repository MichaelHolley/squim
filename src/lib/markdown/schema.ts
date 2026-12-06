import { z } from 'zod';
import type { Editing } from '#lib/artifact/schema.js';

export const markdownBodyLimit = 100_000;

export const markdownBodySchema = z
	.string()
	.max(markdownBodyLimit)
	.describe(
		'The whole document as CommonMark markdown. Its first "# " heading is the title. Raw HTML shows as text and images as links'
	);

export const markdownOpSchema = z.discriminatedUnion('op', [
	z
		.object({
			op: z.literal('replace'),
			find: z
				.string()
				.min(1)
				.describe(
					'Exact text, including whitespace and line breaks, that occurs exactly once in the current document. Include neighbouring words to make it unique'
				),
			replace: z.string().describe('Text that takes its place; empty deletes it')
		})
		.describe('Replace one passage'),
	z
		.object({ op: z.literal('write'), content: markdownBodySchema })
		.describe('Replace the whole document')
]);

export type MarkdownOp = z.infer<typeof markdownOpSchema>;

export type MarkdownSnapshot = {
	kind: 'markdown';
	id: string;
	key: string;
	n: number;
	title: string;
	html: string;
};

/** A snapshot with its message and time. A message describes the edit from the revision before, so it is history. */
export type MarkdownRevision = MarkdownSnapshot & { at: string; message: string };

/** A document in its viewer's overview: `preview` renders its beginning, `sharedBy` names the owner when the viewer is an editor. */
export type MarkdownSummary = Omit<MarkdownRevision, 'html'> & {
	preview: string;
	sharedBy: string | null;
};

export type MarkdownView = { public: boolean } & (
	(MarkdownRevision & Editing) | (MarkdownSnapshot & { canEdit: false })
);

export type EditableMarkdown = Extract<MarkdownView, { canEdit: true }>;
