import { generateRandomString } from 'better-auth/crypto';
import { and, desc, eq, max } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { artifactIdLength } from '#lib/artifact/schema.js';
import type {
	DiagramRevision,
	DiagramSnapshot,
	DiagramSummary,
	DiagramView,
	IconGlyph,
	Revision,
	Scene
} from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { artifact, diagramRevision, user } from '#lib/server/db/schema.js';
import {
	announce,
	canAccess,
	editingOf,
	findArtifact,
	getArtifact,
	type ArtifactRecord,
	type CommitResult
} from '#lib/server/artifact/access.js';
import { icons } from './icons.ts';
import { layoutScene } from './layout.ts';

const revisionColumns = {
	n: diagramRevision.n,
	at: diagramRevision.at,
	message: diagramRevision.message,
	scene: diagramRevision.scene,
	layout: diagramRevision.layout
};

export type DiagramListing = { artifact: ArtifactRecord; latest: Revision; ownerName: string };

/** Diagrams `userId` owns or edits, most recently changed first. */
export function listDiagrams(userId: string, query?: string): DiagramListing[] {
	const other = alias(diagramRevision, 'other');
	const latestN = db
		.select({ n: max(other.n) })
		.from(other)
		.where(eq(other.artifactId, artifact.id));

	const rows = db
		.select({ artifact, ownerName: user.name, ...revisionColumns })
		.from(artifact)
		.innerJoin(
			diagramRevision,
			and(eq(diagramRevision.artifactId, artifact.id), eq(diagramRevision.n, latestN))
		)
		.innerJoin(user, eq(user.id, artifact.ownerId))
		.where(and(eq(artifact.kind, 'diagram'), canAccess(userId, 'edit')))
		.orderBy(desc(diagramRevision.at))
		.all();

	const needle = query?.toLowerCase();

	return rows
		.map(({ artifact, ownerName, ...latest }) => ({ artifact, latest, ownerName }))
		.filter(
			(d) =>
				!needle ||
				d.artifact.key.toLowerCase().includes(needle) ||
				d.latest.scene.title.toLowerCase().includes(needle)
		);
}

/** Returns revision `n` of the diagram, or its latest revision when `n` is omitted. */
export function getRevision(target: ArtifactRecord, n?: number): Revision | undefined {
	return db
		.select(revisionColumns)
		.from(diagramRevision)
		.where(and(eq(diagramRevision.artifactId, target.id), n ? eq(diagramRevision.n, n) : undefined))
		.orderBy(desc(diagramRevision.n))
		.limit(1)
		.get();
}

function glyphsFor(scene: Scene): Record<string, IconGlyph> {
	const used = scene.nodes.flatMap((n) => (n.icon && icons[n.icon] ? [n.icon] : []));
	return Object.fromEntries(used.map((key) => [key, icons[key]]));
}

function toSnapshot(target: ArtifactRecord, revision: Revision): DiagramSnapshot {
	return {
		kind: 'diagram',
		id: target.id,
		key: target.key,
		n: revision.n,
		title: revision.scene.title,
		scene: revision.scene,
		layout: revision.layout,
		icons: glyphsFor(revision.scene)
	};
}

function toRevision(target: ArtifactRecord, revision: Revision): DiagramRevision {
	return { ...toSnapshot(target, revision), at: revision.at, message: revision.message };
}

export function getSnapshot(
	target: ArtifactRecord | undefined,
	n?: number
): DiagramSnapshot | null {
	const found = target && getRevision(target, n);
	return target && found ? toSnapshot(target, found) : null;
}

/** The latest revision as `userId` may see it, or `null` when they can't view the diagram. */
export function viewDiagram(id: string, userId: string | undefined): DiagramView | null {
	const target = getArtifact(id, userId, 'view', 'diagram');
	const latest = target && getRevision(target);
	if (!target || !latest) return null;

	const editing = editingOf(target, userId);
	return editing
		? { ...toRevision(target, latest), public: target.public, ...editing }
		: { ...toSnapshot(target, latest), public: target.public, canEdit: false };
}

/** Revision `n`, or `null` when it doesn't exist or `userId` may not see the diagram's history. */
export function viewRevision(id: string, userId: string, n: number): DiagramRevision | null {
	const target = getArtifact(id, userId, 'history', 'diagram');
	const found = target && getRevision(target, n);
	return target && found ? toRevision(target, found) : null;
}

export function diagramSummaries(userId: string): DiagramSummary[] {
	return listDiagrams(userId).map(({ artifact, latest, ownerName }) => ({
		...toRevision(artifact, latest),
		sharedBy: artifact.ownerId === userId ? null : ownerName
	}));
}

const sameScene = (a: Scene, b: Scene) => JSON.stringify(a) === JSON.stringify(b);

export async function createDiagram(
	userId: string,
	key: string,
	message: string,
	scene: Scene
): Promise<CommitResult<Revision>> {
	const existing = findArtifact(userId, 'diagram', key);
	if (existing) {
		const latest = getRevision(existing)!;
		return sameScene(latest.scene, scene)
			? { status: 'existing', artifact: existing, revision: latest }
			: {
					status: 'error',
					code: 'KEY_EXISTS',
					message: `A diagram with key "${key}" already exists with id "${existing.id}". Use diagram_get and diagram_edit with that id, or pick another key.`
				};
	}

	const layout = await layoutScene(scene);
	const now = new Date().toISOString();
	const created: ArtifactRecord = {
		id: generateRandomString(artifactIdLength, 'a-z', '0-9'),
		ownerId: userId,
		kind: 'diagram',
		key,
		public: false,
		createdAt: now
	};
	const first: Revision = { n: 1, at: now, message, scene, layout };

	// Inserted after the async layout, so a concurrent create of the same key may have won meanwhile.
	const inserted = db.transaction((tx) => {
		const { changes } = tx.insert(artifact).values(created).onConflictDoNothing().run();
		if (changes)
			tx.insert(diagramRevision)
				.values({ artifactId: created.id, ...first })
				.run();
		return changes > 0;
	});
	if (!inserted) return createDiagram(userId, key, message, scene);

	announce(created.id);
	return { status: 'saved', artifact: created, revision: first };
}

export async function commitRevision(
	target: ArtifactRecord,
	userId: string,
	baseRevision: number,
	message: string,
	scene: Scene
): Promise<CommitResult<Revision>> {
	const base = getRevision(target)!;
	if (sameScene(base.scene, scene)) return { status: 'noop', artifact: target, revision: base };

	const layout = await layoutScene(scene);

	// Checked after the async layout, so an edit can't land once access ended or another edit won the base.
	const current = getArtifact(target.id, userId, 'edit', 'diagram');
	const latest = current && getRevision(current);
	if (!current || !latest) {
		return {
			status: 'error',
			code: 'NOT_FOUND',
			message: `No diagram with id "${target.id}"; it was deleted or stopped being shared with you while this edit was being saved.`
		};
	}
	if (latest.n !== baseRevision) {
		return {
			status: 'error',
			code: 'REVISION_CONFLICT',
			message: `baseRevision is ${baseRevision} but the diagram is at revision ${latest.n}. Call diagram_get and reapply your ops.`
		};
	}

	const saved: Revision = {
		n: latest.n + 1,
		at: new Date().toISOString(),
		message,
		scene,
		layout
	};
	db.insert(diagramRevision)
		.values({ artifactId: current.id, ...saved })
		.run();

	announce(current.id);
	return { status: 'saved', artifact: current, revision: saved };
}
