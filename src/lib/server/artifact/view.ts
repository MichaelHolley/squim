import type { ArtifactSummary, ArtifactView } from '#lib/artifact/views.js';
import { diagramSummaries, viewDiagram } from '#lib/server/diagram/store.js';
import { markdownSummaries, viewMarkdown } from '#lib/server/markdown/store.js';
import { getArtifact } from './access.ts';

/** The latest revision of any kind as `userId` may see it, or `null` when they can't view the artifact. */
export function viewArtifact(id: string, userId: string | undefined): ArtifactView | null {
	const kind = getArtifact(id, userId, 'view')?.kind;
	if (kind === 'markdown') return viewMarkdown(id, userId);
	if (kind === 'diagram') return viewDiagram(id, userId);
	return null;
}

/** Every artifact `userId` owns or edits, most recently changed first. */
export function listSummaries(userId: string): ArtifactSummary[] {
	return [...diagramSummaries(userId), ...markdownSummaries(userId)].sort((a, b) =>
		b.at.localeCompare(a.at)
	);
}
