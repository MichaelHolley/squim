import type { ArtifactRecord } from '#lib/server/artifact/access.js';
import { ownerNote } from '#lib/server/artifact/outline.js';
import type { MarkdownRevisionRecord } from './store.ts';
import { titleOf } from './render.ts';

export function toHeader(
	target: ArtifactRecord,
	revision: MarkdownRevisionRecord,
	sharedBy: string | null = null
): string {
	return [
		`# ${titleOf(revision.body, target.key)}`,
		`id: ${target.id} · key: ${target.key}${ownerNote(sharedBy)} · revision: ${revision.n} · saved: ${revision.at}`
	].join('\n');
}
