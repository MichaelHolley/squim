import { z } from 'zod';

export const artifactIdLength = 12;

export const artifactIdSchema = z
	.string()
	.regex(
		new RegExp(`^[a-z0-9]{${artifactIdLength}}$`),
		`An artifact id is ${artifactIdLength} lowercase letters or digits. Use artifact_find to look it up`
	);

export const artifactKinds = ['diagram', 'markdown'] as const;

export const artifactKindSchema = z.enum(artifactKinds);

export type ArtifactKind = z.infer<typeof artifactKindSchema>;

export type Person = { id: string; name: string; email: string };

/** What owners and editors see beside the content, so they can manage the artifact. */
export type Editing = { canEdit: true; canDelete: boolean; owner: Person; editors: Person[] };

export const artifactNouns: Record<ArtifactKind, string> = {
	diagram: 'diagram',
	markdown: 'document'
};
