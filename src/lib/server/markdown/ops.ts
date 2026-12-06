import { markdownBodyLimit, type MarkdownOp } from '#lib/markdown/schema.js';

export type MarkdownIssue = {
	code: 'NO_MATCH' | 'AMBIGUOUS_MATCH' | 'TOO_LONG';
	id: string;
	message: string;
	fix: string;
};

const occurrences = (body: string, find: string) => body.split(find).length - 1;

export function applyMarkdownOps(
	body: string,
	ops: MarkdownOp[]
): { body: string; errors: [] } | { body?: undefined; errors: MarkdownIssue[] } {
	let next = body;
	const errors: MarkdownIssue[] = [];

	ops.forEach((op, index) => {
		const id = `op ${index + 1}`;
		if (op.op === 'write') {
			next = op.content;
			return;
		}

		const count = occurrences(next, op.find);
		if (count !== 1) {
			errors.push(
				count === 0
					? {
							code: 'NO_MATCH',
							id,
							message: 'The find text does not occur in the document',
							fix: 'Copy the exact text, including whitespace and line breaks, from markdown_get'
						}
					: {
							code: 'AMBIGUOUS_MATCH',
							id,
							message: `The find text occurs ${count} times`,
							fix: 'Include neighbouring words so it occurs exactly once'
						}
			);
			return;
		}

		// Sliced rather than String.replace, which would read `$&` and friends in the replacement.
		const at = next.indexOf(op.find);
		next = next.slice(0, at) + op.replace + next.slice(at + op.find.length);
	});

	if (next.length > markdownBodyLimit) {
		errors.push({
			code: 'TOO_LONG',
			id: 'document',
			message: `The document would be ${next.length} characters, over the limit of ${markdownBodyLimit}`,
			fix: 'Shorten it, or split it into several documents'
		});
	}

	return errors.length ? { errors } : { body: next, errors: [] };
}
