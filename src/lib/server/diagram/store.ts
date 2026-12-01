import { generateRandomString } from 'better-auth/crypto';
import { and, desc, eq, max, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import {
	diagramIdLength,
	type DiagramRevision,
	type DiagramSnapshot,
	type DiagramView,
	type IconGlyph,
	type Revision,
	type Scene
} from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { diagram, revision } from '#lib/server/db/schema.js';
import { icons } from './icons.ts';
import { layoutScene } from './layout.ts';

// Lives on globalThis so Vite HMR re-imports of this module keep notifying existing watchers.
const events: EventTarget = ((globalThis as { __squimEvents?: EventTarget }).__squimEvents ??=
	new EventTarget());

const revisionColumns = {
	n: revision.n,
	at: revision.at,
	message: revision.message,
	scene: revision.scene,
	layout: revision.layout
};

export type DiagramRecord = typeof diagram.$inferSelect;

export type Access = 'view' | 'history' | 'edit' | 'delete';

/**
 * The single rule for who may do what with a diagram. `view` is its latest revision, open to anyone once
 * it is public; earlier revisions, edits, visibility and deletion stay with the owner.
 */
export function canAccess(userId: string | undefined, access: Access): SQL {
	const owns = userId ? eq(diagram.ownerId, userId) : sql`0`;
	return access === 'view' ? or(owns, eq(diagram.public, true))! : owns;
}

export type CommitResult =
	| { status: 'saved' | 'noop' | 'existing'; diagram: DiagramRecord; revision: Revision }
	| { status: 'error'; code: 'KEY_EXISTS' | 'REVISION_CONFLICT' | 'NOT_FOUND'; message: string };

export type DiagramListing = { diagram: DiagramRecord; latest: Revision };

export function listDiagrams(userId: string, query?: string): DiagramListing[] {
	const other = alias(revision, 'other');
	const latestN = db
		.select({ n: max(other.n) })
		.from(other)
		.where(eq(other.diagramId, diagram.id));

	const rows = db
		.select({ diagram, ...revisionColumns })
		.from(diagram)
		.innerJoin(revision, and(eq(revision.diagramId, diagram.id), eq(revision.n, latestN)))
		.where(canAccess(userId, 'edit'))
		.orderBy(desc(revision.at))
		.all();

	const needle = query?.toLowerCase();

	return rows
		.map(({ diagram, ...latest }) => ({ diagram, latest }))
		.filter(
			(d) =>
				!needle ||
				d.diagram.key.toLowerCase().includes(needle) ||
				d.latest.scene.title.toLowerCase().includes(needle)
		);
}

function findDiagram(userId: string, key: string): DiagramRecord | undefined {
	return db
		.select()
		.from(diagram)
		.where(and(eq(diagram.ownerId, userId), eq(diagram.key, key)))
		.get();
}

export function getDiagram(
	id: string,
	userId: string | undefined,
	access: Access
): DiagramRecord | undefined {
	return db
		.select()
		.from(diagram)
		.where(and(eq(diagram.id, id), canAccess(userId, access)))
		.get();
}

/** Returns revision `n` of the diagram, or its latest revision when `n` is omitted. */
export function getRevision(target: DiagramRecord, n?: number): Revision | undefined {
	return db
		.select(revisionColumns)
		.from(revision)
		.where(and(eq(revision.diagramId, target.id), n ? eq(revision.n, n) : undefined))
		.orderBy(desc(revision.n))
		.limit(1)
		.get();
}

export function deleteDiagram(id: string, userId: string): DiagramRecord | undefined {
	const target = db
		.delete(diagram)
		.where(and(eq(diagram.id, id), canAccess(userId, 'delete')))
		.returning()
		.get();

	if (target) announce(target);
	return target;
}

export function deleteAllDiagrams(userId: string): DiagramRecord[] {
	const removed = db.delete(diagram).where(canAccess(userId, 'delete')).returning().all();

	removed.forEach(announce);
	return removed;
}

export function setVisibility(
	id: string,
	userId: string,
	isPublic: boolean
): DiagramRecord | undefined {
	const target = db
		.update(diagram)
		.set({ public: isPublic })
		.where(and(eq(diagram.id, id), canAccess(userId, 'edit')))
		.returning()
		.get();

	if (target) announce(target);
	return target;
}

function glyphsFor(scene: Scene): Record<string, IconGlyph> {
	const used = scene.nodes.flatMap((n) => (n.icon && icons[n.icon] ? [n.icon] : []));
	return Object.fromEntries(used.map((key) => [key, icons[key]]));
}

function toSnapshot(target: DiagramRecord, revision: Revision): DiagramSnapshot {
	return {
		id: target.id,
		key: target.key,
		n: revision.n,
		title: revision.scene.title,
		scene: revision.scene,
		layout: revision.layout,
		icons: glyphsFor(revision.scene)
	};
}

function toRevision(target: DiagramRecord, revision: Revision): DiagramRevision {
	return { ...toSnapshot(target, revision), at: revision.at, message: revision.message };
}

export function getSnapshot(target: DiagramRecord | undefined, n?: number): DiagramSnapshot | null {
	const found = target && getRevision(target, n);
	return target && found ? toSnapshot(target, found) : null;
}

/** The latest revision as `userId` may see it, or `null` when they can't view the diagram. */
export function viewDiagram(id: string, userId: string | undefined): DiagramView | null {
	const target = getDiagram(id, userId, 'view');
	const latest = target && getRevision(target);
	if (!target || !latest) return null;

	return getDiagram(id, userId, 'edit')
		? { ...toRevision(target, latest), public: target.public, canEdit: true }
		: { ...toSnapshot(target, latest), public: target.public, canEdit: false };
}

/** Revision `n` for its owner, or `null` when it doesn't exist or `userId` may not see the diagram's history. */
export function viewRevision(id: string, userId: string, n: number): DiagramRevision | null {
	const target = getDiagram(id, userId, 'history');
	const found = target && getRevision(target, n);
	return target && found ? toRevision(target, found) : null;
}

export function listSummaries(userId: string): DiagramRevision[] {
	return listDiagrams(userId).map(({ diagram, latest }) => toRevision(diagram, latest));
}

const sameScene = (a: Scene, b: Scene) => JSON.stringify(a) === JSON.stringify(b);

export async function createDiagram(
	userId: string,
	key: string,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const existing = findDiagram(userId, key);
	if (existing) {
		const latest = getRevision(existing)!;
		return sameScene(latest.scene, scene)
			? { status: 'existing', diagram: existing, revision: latest }
			: {
					status: 'error',
					code: 'KEY_EXISTS',
					message: `A diagram with key "${key}" already exists with id "${existing.id}". Use diagram_get and diagram_edit with that id, or pick another key.`
				};
	}

	const layout = await layoutScene(scene);
	const now = new Date().toISOString();
	const created: DiagramRecord = {
		id: generateRandomString(diagramIdLength, 'a-z', '0-9'),
		ownerId: userId,
		key,
		public: false,
		createdAt: now
	};
	const first: Revision = { n: 1, at: now, message, scene, layout };

	// Inserted after the async layout, so a concurrent create of the same key may have won meanwhile.
	const inserted = db.transaction((tx) => {
		const { changes } = tx.insert(diagram).values(created).onConflictDoNothing().run();
		if (changes)
			tx.insert(revision)
				.values({ diagramId: created.id, ...first })
				.run();
		return changes > 0;
	});
	if (!inserted) return createDiagram(userId, key, message, scene);

	announce(created);
	return { status: 'saved', diagram: created, revision: first };
}

export async function commitRevision(
	target: DiagramRecord,
	baseRevision: number,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const base = getRevision(target)!;
	if (sameScene(base.scene, scene)) return { status: 'noop', diagram: target, revision: base };

	const layout = await layoutScene(scene);

	// Checked after the async layout so two concurrent edits can't both land on the same base.
	const current = getRevision(target);
	if (!current) {
		return {
			status: 'error',
			code: 'NOT_FOUND',
			message: `Diagram "${target.id}" was deleted while this edit was being saved.`
		};
	}
	if (current.n !== baseRevision) {
		return {
			status: 'error',
			code: 'REVISION_CONFLICT',
			message: `baseRevision is ${baseRevision} but the diagram is at revision ${current.n}. Call diagram_get and reapply your ops.`
		};
	}

	const saved: Revision = {
		n: current.n + 1,
		at: new Date().toISOString(),
		message,
		scene,
		layout
	};
	db.insert(revision)
		.values({ diagramId: target.id, ...saved })
		.run();

	announce(target);
	return { status: 'saved', diagram: target, revision: saved };
}

function announce(target: DiagramRecord) {
	events.dispatchEvent(new CustomEvent('change', { detail: target }));
}

export type ChangeFilter = { id: string } | { ownerId: string };

/**
 * Resolves with the changed diagram once one matching `filter` gets a new revision or is deleted,
 * or with `undefined` once `signal` aborts, so a watcher that stops waiting never leaves a rejection unhandled.
 */
export function nextChange(
	filter: ChangeFilter,
	signal?: AbortSignal
): Promise<DiagramRecord | undefined> {
	return new Promise((resolve) => {
		const onChange = (event: Event) => {
			const changed = (event as CustomEvent<DiagramRecord>).detail;
			const matches =
				'id' in filter ? changed.id === filter.id : changed.ownerId === filter.ownerId;
			if (!matches) return;

			cleanup();
			resolve(changed);
		};
		const onAbort = () => {
			cleanup();
			resolve(undefined);
		};
		const cleanup = () => {
			events.removeEventListener('change', onChange);
			signal?.removeEventListener('abort', onAbort);
		};

		events.addEventListener('change', onChange);
		signal?.addEventListener('abort', onAbort);
	});
}

/**
 * Yields `read()` now and after every change matching `filter`. It listens across each yield, because
 * `query.live` resumes only once the client took the value, and stops listening when closed at a yield.
 */
export async function* watchChanges<T>(
	filter: ChangeFilter,
	signal: AbortSignal,
	read: () => T
): AsyncGenerator<T, void> {
	const closed = new AbortController();
	const stop = AbortSignal.any([signal, closed.signal]);
	try {
		while (!stop.aborted) {
			const changed = nextChange(filter, stop);
			yield read();
			await changed;
		}
	} finally {
		closed.abort();
	}
}
