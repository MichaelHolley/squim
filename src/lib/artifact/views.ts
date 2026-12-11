import type { DiagramSummary, DiagramView } from '#lib/diagram/schema.js';
import type { MarkdownSummary, MarkdownView } from '#lib/markdown/schema.js';

export type ArtifactView = DiagramView | MarkdownView;

export type ArtifactSummary = DiagramSummary | MarkdownSummary;

export type EditableArtifact = Extract<ArtifactView, { canEdit: true }>;
