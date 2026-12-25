import { getArtifact, type ArtifactRecord, type CommitResult } from './access.ts';

export function artifactOf<R>(result: CommitResult<R>): ArtifactRecord {
	if (result.status === 'error') throw new Error(result.message);
	return result.artifact;
}

export const levels = ['view', 'history', 'edit', 'delete'] as const;

export const allowed = (id: string, userId: string | undefined) =>
	levels.filter((access) => getArtifact(id, userId, access));
