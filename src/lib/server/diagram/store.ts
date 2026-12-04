import { generateRandomString } from 'better-auth/crypto';
import { and, asc, desc, eq, exists, max, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import {
	diagramIdLength,
	type DiagramRevision,
	type DiagramSnapshot,
	type DiagramSummary,
	type DiagramView,
	type IconGlyph,
	type Person,
	type Revision,
	type Scene
} from '#lib/diagram/schema.js';
import { db } from '#lib/server/db/index.js';
import { diagram, diagramEditor, revision, user } from '#lib/server/db/schema.js';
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
 * it is public; earlier revisions, edits, visibility and editors stay with the owner and editors, and
 * deletion with the owner alone.
 */
export function canAccess(userId: string | undefined, access: Access): SQL {
	if (!userId) return access === 'view' ? eq(diagram.public, true) : sql`0`;

	const owns = eq(diagram.ownerId, userId);
	if (access === 'delete') return owns;

	const edits = exists(
		db
			.select({ one: sql`1` })
			.from(diagramEditor)
			.where(and(eq(diagramEditor.diagramId, diagram.id), eq(diagramEditor.userId, userId)))
	);
	return access === 'view' ? or(owns, edits, eq(diagram.public, true))! : or(owns, edits)!;
}

export type CommitResult =
	| { status: 'saved' | 'noop' | 'existing'; diagram: DiagramRecord; revision: Revision }
	| { status: 'error'; code: 'KEY_EXISTS' | 'REVISION_CONFLICT' | 'NOT_FOUND'; message: string };

export type DiagramListing = { diagram: DiagramRecord; latest: Revision; ownerName: string };

/** Diagrams `userId` owns or edits, most recently changed first. */

export function listDiagrams(userId: string, query?: string): DiagramListing[] {
	const other = alias(revision, 'other');
	const latestN = db
		.select({ n: max(other.n) })
		.from(other)
		.where(eq(other.diagramId, diagram.id));

	const rows = db
		.select({ diagram, ownerName: user.name, ...revisionColumns })
		.from(diagram)
		.innerJoin(revision, and(eq(revision.diagramId, diagram.id), eq(revision.n, latestN)))
		.innerJoin(user, eq(user.id, diagram.ownerId))
		.where(canAccess(userId, 'edit'))
		.orderBy(desc(revision.at))
		.all();

	const needle = query?.toLowerCase();

	return rows
		.map(({ diagram, ownerName, ...latest }) => ({ diagram, latest, ownerName }))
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

const personColumns = { id: user.id, name: user.name, email: user.email };

/** Editors in the order they were added. */
function editorsOf(id: string): Person[] {
	return (
		db
			.select(personColumns)
			.from(diagramEditor)
			.innerJoin(user, eq(user.id, diagramEditor.userId))
			.where(eq(diagramEditor.diagramId, id))
			// rowid breaks ties between editors added within the same millisecond.
			.orderBy(asc(diagramEditor.addedAt), sql`${diagramEditor}.rowid`)
			.all()
	);
}

/** The owner's name when `userId` edits the diagram without owning it, otherwise `null`. */
export function sharedBy(id: string, userId: string): string | null {
	const found = db
		.select({ ownerId: diagram.ownerId, name: user.name })
		.from(diagram)
		.innerJoin(user, eq(user.id, diagram.ownerId))
		.where(and(eq(diagram.id, id), canAccess(userId, 'history')))
		.get();
	return found && found.ownerId !== userId ? found.name : null;
}

function ownerOf(target: DiagramRecord): Person {
	return db.select(personColumns).from(user).where(eq(user.id, target.ownerId)).get()!;
}

/** The owner and editors, who are told about every change, including one that ends their access. */
function membersOf(id: string): string[] {
	const owner = db.select({ id: diagram.ownerId }).from(diagram).where(eq(diagram.id, id)).get();
	const editors = db
		.select({ id: diagramEditor.userId })
		.from(diagramEditor)
		.where(eq(diagramEditor.diagramId, id))
		.all();

	return [owner, ...editors].flatMap((member) => (member ? [member.id] : []));
}

export function deleteDiagram(id: string, userId: string): DiagramRecord | undefined {
	const audience = membersOf(id);
	const target = db
		.delete(diagram)
		.where(and(eq(diagram.id, id), canAccess(userId, 'delete')))
		.returning()
		.get();

	if (target) announce(target.id, audience);
	return target;
}

export function deleteAllDiagrams(userId: string): DiagramRecord[] {
	const owned = db
		.select({ id: diagram.id })
		.from(diagram)
		.where(canAccess(userId, 'delete'))
		.all();
	const audiences = new Map(owned.map(({ id }) => [id, membersOf(id)]));
	const removed = db.delete(diagram).where(canAccess(userId, 'delete')).returning().all();

	removed.forEach((target) => announce(target.id, audiences.get(target.id)));
	return removed;
}

export type AddEditorResult = 'ok' | 'NOT_FOUND' | 'NO_ACCOUNT';

/** Makes the account with `email` an editor. Adding the owner or an existing editor changes nothing. */
export function addEditor(id: string, userId: string, email: string): AddEditorResult {
	if (!getDiagram(id, userId, 'edit')) return 'NOT_FOUND';

	const editor = db
		.select({ id: user.id })
		.from(user)
		.where(sql`lower(${user.email}) = ${email.toLowerCase()}`)
		.get();
	if (!editor) return 'NO_ACCOUNT';

	const { changes } = db
		.insert(diagramEditor)
		.select(
			db
				.select({
					diagramId: diagram.id,
					userId: sql<string>`${editor.id}`.as('user_id'),
					addedAt: sql<string>`${new Date().toISOString()}`.as('added_at')
				})
				.from(diagram)
				.where(and(eq(diagram.id, id), canAccess(userId, 'edit'), ne(diagram.ownerId, editor.id)))
		)
		.onConflictDoNothing()
		.run();

	if (changes) announce(id);
	return 'ok';
}

/** Removes an editor, returning `false` when `userId` can't edit the diagram. The owner can't be removed. */
export function removeEditor(id: string, userId: string, editorId: string): boolean {
	if (!getDiagram(id, userId, 'edit')) return false;

	const audience = membersOf(id);
	const { changes } = db
		.delete(diagramEditor)
		.where(
			and(
				eq(diagramEditor.diagramId, id),
				eq(diagramEditor.userId, editorId),
				exists(
					db
						.select({ one: sql`1` })
						.from(diagram)
						.where(and(eq(diagram.id, id), canAccess(userId, 'edit')))
				)
			)
		)
		.run();

	if (changes) announce(id, audience);
	return true;
}

/** Ends `userId`'s access to every diagram they edit but don't own. */
export function leaveSharedDiagrams(userId: string) {
	const shared = db
		.select({ id: diagramEditor.diagramId })
		.from(diagramEditor)
		.where(eq(diagramEditor.userId, userId))
		.all();

	for (const { id } of shared) removeEditor(id, userId, userId);
}

function freeKey(userId: string, key: string): string {
	let candidate = key;
	for (let n = 2; findDiagram(userId, candidate); n++) candidate = `${key}-${n}`;
	return candidate;
}

/**
 * Passes every diagram `userId` owns that has editors to the editor added first, who stops being an editor.
 * A key the heir already uses gets a numeric suffix.
 */
export function passOnSharedDiagrams(userId: string) {
	const owned = db.select().from(diagram).where(canAccess(userId, 'delete')).all();

	for (const target of owned) {
		const [heir] = editorsOf(target.id);
		if (!heir) continue;

		const audience = membersOf(target.id);
		db.delete(diagramEditor)
			.where(and(eq(diagramEditor.diagramId, target.id), eq(diagramEditor.userId, heir.id)))
			.run();
		db.update(diagram)
			.set({ ownerId: heir.id, key: freeKey(heir.id, target.key) })
			.where(and(eq(diagram.id, target.id), canAccess(userId, 'delete')))
			.run();
		announce(target.id, audience);
	}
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

	if (target) announce(target.id);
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
		? {
				...toRevision(target, latest),
				public: target.public,
				canEdit: true,
				canDelete: Boolean(getDiagram(id, userId, 'delete')),
				owner: ownerOf(target),
				editors: editorsOf(id)
			}
		: { ...toSnapshot(target, latest), public: target.public, canEdit: false };
}

/** Revision `n`, or `null` when it doesn't exist or `userId` may not see the diagram's history. */
export function viewRevision(id: string, userId: string, n: number): DiagramRevision | null {
	const target = getDiagram(id, userId, 'history');
	const found = target && getRevision(target, n);
	return target && found ? toRevision(target, found) : null;
}

export function listSummaries(userId: string): DiagramSummary[] {
	return listDiagrams(userId).map(({ diagram, latest, ownerName }) => ({
		...toRevision(diagram, latest),
		sharedBy: diagram.ownerId === userId ? null : ownerName
	}));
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

	announce(created.id);
	return { status: 'saved', diagram: created, revision: first };
}

export async function commitRevision(
	target: DiagramRecord,
	userId: string,
	baseRevision: number,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const base = getRevision(target)!;
	if (sameScene(base.scene, scene)) return { status: 'noop', diagram: target, revision: base };

	const layout = await layoutScene(scene);

	// Checked after the async layout, so an edit can't land once access ended or another edit won the base.
	const current = getDiagram(target.id, userId, 'edit') && getRevision(target);
	if (!current) {
		return {
			status: 'error',
			code: 'NOT_FOUND',
			message: `No diagram with id "${target.id}"; it was deleted or stopped being shared with you while this edit was being saved.`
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

	announce(target.id);
	return { status: 'saved', diagram: target, revision: saved };
}

/** A change to diagram `id`, with the users who could edit it before or after. */
export type DiagramChange = { id: string; audience: string[] };

function announce(id: string, audience = membersOf(id)) {
	events.dispatchEvent(new CustomEvent<DiagramChange>('change', { detail: { id, audience } }));
}

export type ChangeFilter = { id: string } | { userId: string };

/**
 * Resolves with the change once a diagram matching `filter` changes or is deleted, or with `undefined`
 * once `signal` aborts, so a watcher that stops waiting never leaves a rejection unhandled.
 */
export function nextChange(
	filter: ChangeFilter,
	signal?: AbortSignal
): Promise<DiagramChange | undefined> {
	return new Promise((resolve) => {
		const onChange = (event: Event) => {
			const changed = (event as CustomEvent<DiagramChange>).detail;
			const matches =
				'id' in filter ? changed.id === filter.id : changed.audience.includes(filter.userId);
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
