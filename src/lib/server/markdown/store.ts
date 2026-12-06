import { generateRandomString } from 'better-auth/crypto';
import { and, desc, eq, max } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { artifactIdLength } from '#lib/artifact/schema.js';
import type {
	MarkdownRevision,
	MarkdownSnapshot,
	MarkdownSummary,
	MarkdownView
} from '#lib/markdown/schema.js';
import { db } from '#lib/server/db/index.js';
import { artifact, markdownRevision, user } from '#lib/server/db/schema.js';
import {
	announce,
	canAccess,
	editingOf,
	findArtifact,
	getArtifact,
	type ArtifactRecord,
	type CommitResult
} from '#lib/server/artifact/access.js';
import { renderDocument, renderMarkdown, titleOf } from './render.ts';

const revisionColumns = {
	n: markdownRevision.n,
	at: markdownRevision.at,
	message: markdownRevision.message,
	body: markdownRevision.body
};

export type MarkdownRevisionRecord = { n: number; at: string; message: string; body: string };

export type MarkdownListing = {
	artifact: ArtifactRecord;
	latest: MarkdownRevisionRecord;
	title: string;
	ownerName: string;
};

const previewLength = 2_000;

/** Documents `userId` owns or edits, most recently changed first. */
export function listMarkdown(userId: string, query?: string): MarkdownListing[] {
	const other = alias(markdownRevision, 'other');
	const latestN = db
		.select({ n: max(other.n) })
		.from(other)
		.where(eq(other.artifactId, artifact.id));

	const rows = db
		.select({ artifact, ownerName: user.name, ...revisionColumns })
		.from(artifact)
		.innerJoin(
			markdownRevision,
			and(eq(markdownRevision.artifactId, artifact.id), eq(markdownRevision.n, latestN))
		)
		.innerJoin(user, eq(user.id, artifact.ownerId))
		.where(and(eq(artifact.kind, 'markdown'), canAccess(userId, 'edit')))
		.orderBy(desc(markdownRevision.at))
		.all();

	const needle = query?.toLowerCase();

	return rows
		.map(({ artifact, ownerName, ...latest }) => ({
			artifact,
			latest,
			title: titleOf(latest.body, artifact.key),
			ownerName
		}))
		.filter(
			(d) =>
				!needle ||
				d.artifact.key.toLowerCase().includes(needle) ||
				d.title.toLowerCase().includes(needle)
		);
}

/** Returns revision `n` of the document, or its latest revision when `n` is omitted. */
export function getMarkdownRevision(
	target: ArtifactRecord,
	n?: number
): MarkdownRevisionRecord | undefined {
	return db
		.select(revisionColumns)
		.from(markdownRevision)
		.where(
			and(eq(markdownRevision.artifactId, target.id), n ? eq(markdownRevision.n, n) : undefined)
		)
		.orderBy(desc(markdownRevision.n))
		.limit(1)
		.get();
}

function toSnapshot(target: ArtifactRecord, revision: MarkdownRevisionRecord): MarkdownSnapshot {
	return {
		kind: 'markdown',
		id: target.id,
		key: target.key,
		n: revision.n,
		...renderDocument(revision.body, target.key)
	};
}

function toRevision(target: ArtifactRecord, revision: MarkdownRevisionRecord): MarkdownRevision {
	return { ...toSnapshot(target, revision), at: revision.at, message: revision.message };
}

/** The latest revision as `userId` may see it, or `null` when they can't view the document. */
export function viewMarkdown(id: string, userId: string | undefined): MarkdownView | null {
	const target = getArtifact(id, userId, 'view', 'markdown');
	const latest = target && getMarkdownRevision(target);
	if (!target || !latest) return null;

	const editing = editingOf(target, userId);
	return editing
		? { ...toRevision(target, latest), public: target.public, ...editing }
		: { ...toSnapshot(target, latest), public: target.public, canEdit: false };
}

/** Revision `n`, or `null` when it doesn't exist or `userId` may not see the document's history. */
export function viewMarkdownRevision(
	id: string,
	userId: string,
	n: number
): MarkdownRevision | null {
	const target = getArtifact(id, userId, 'history', 'markdown');
	const found = target && getMarkdownRevision(target, n);
	return target && found ? toRevision(target, found) : null;
}

function previewOf(body: string): string {
	if (body.length <= previewLength) return body;

	const cut = body.slice(0, previewLength);
	const lineEnd = cut.lastIndexOf('\n');
	return lineEnd > 0 ? cut.slice(0, lineEnd) : cut;
}

export function markdownSummaries(userId: string): MarkdownSummary[] {
	return listMarkdown(userId).map(({ artifact, latest, title, ownerName }) => ({
		kind: 'markdown',
		id: artifact.id,
		key: artifact.key,
		n: latest.n,
		title,
		at: latest.at,
		message: latest.message,
		preview: renderMarkdown(previewOf(latest.body)),
		sharedBy: artifact.ownerId === userId ? null : ownerName
	}));
}

export function createMarkdown(
	userId: string,
	key: string,
	message: string,
	body: string
): CommitResult<MarkdownRevisionRecord> {
	const result = db.transaction((): CommitResult<MarkdownRevisionRecord> => {
		const existing = findArtifact(userId, 'markdown', key);
		if (existing) {
			const latest = getMarkdownRevision(existing)!;
			return latest.body === body
				? { status: 'existing', artifact: existing, revision: latest }
				: {
						status: 'error',
						code: 'KEY_EXISTS',
						message: `A markdown document with key "${key}" already exists with id "${existing.id}". Use markdown_get and markdown_edit with that id, or pick another key.`
					};
		}

		const now = new Date().toISOString();
		const created: ArtifactRecord = {
			id: generateRandomString(artifactIdLength, 'a-z', '0-9'),
			ownerId: userId,
			kind: 'markdown',
			key,
			public: false,
			createdAt: now
		};
		const first: MarkdownRevisionRecord = { n: 1, at: now, message, body };

		db.insert(artifact).values(created).run();
		db.insert(markdownRevision)
			.values({ artifactId: created.id, ...first })
			.run();
		return { status: 'saved', artifact: created, revision: first };
	});

	if (result.status === 'saved') announce(result.artifact.id);
	return result;
}

export function commitMarkdown(
	target: ArtifactRecord,
	userId: string,
	baseRevision: number,
	message: string,
	body: string
): CommitResult<MarkdownRevisionRecord> {
	const result = db.transaction((): CommitResult<MarkdownRevisionRecord> => {
		const current = getArtifact(target.id, userId, 'edit', 'markdown');
		const latest = current && getMarkdownRevision(current);
		if (!current || !latest) {
			return {
				status: 'error',
				code: 'NOT_FOUND',
				message: `No markdown document with id "${target.id}"`
			};
		}
		if (latest.n !== baseRevision) {
			return {
				status: 'error',
				code: 'REVISION_CONFLICT',
				message: `baseRevision is ${baseRevision} but the document is at revision ${latest.n}. Call markdown_get and reapply your ops.`
			};
		}
		if (latest.body === body) return { status: 'noop', artifact: current, revision: latest };

		const saved: MarkdownRevisionRecord = {
			n: latest.n + 1,
			at: new Date().toISOString(),
			message,
			body
		};
		db.insert(markdownRevision)
			.values({ artifactId: current.id, ...saved })
			.run();
		return { status: 'saved', artifact: current, revision: saved };
	});

	if (result.status === 'saved') announce(target.id);
	return result;
}
