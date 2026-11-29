import { generateRandomString } from 'better-auth/crypto';
import { and, asc, desc, eq, exists, inArray, max, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import {
	diagramIdLength,
	type DiagramSnapshot,
	type DiagramView,
	type IconGlyph,
	type Member,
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
 * it is public; earlier revisions, edits, visibility and editors are for the owner and editors;
 * deletion stays with the owner.
 */
export function canAccess(userId: string | undefined, access: Access): SQL {
	const isPublic = eq(diagram.public, true);
	if (!userId) return access === 'view' ? isPublic : sql`0`;

	const owns = eq(diagram.ownerId, userId);
	if (access === 'delete') return owns;

	const edits = exists(
		db
			.select({ one: sql`1` })
			.from(diagramEditor)
			.where(and(eq(diagramEditor.diagramId, diagram.id), eq(diagramEditor.userId, userId)))
	);
	const member = or(owns, edits)!;
	return access === 'view' ? or(member, isPublic)! : member;
}

export type CommitResult =
	| { status: 'saved' | 'noop' | 'existing'; diagram: DiagramRecord; revision: Revision }
	| { status: 'error'; code: 'KEY_EXISTS' | 'REVISION_CONFLICT' | 'NOT_FOUND'; message: string };

/** `sharedBy` is the owner's name when the diagram was shared with the caller, `null` when it is theirs. */
export type DiagramListing = { diagram: DiagramRecord; latest: Revision; sharedBy: string | null };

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
		.map(({ diagram, ownerName, ...latest }) => ({
			diagram,
			latest,
			sharedBy: diagram.ownerId === userId ? null : ownerName
		}))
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
	const editors = editorIds(id);
	const target = db
		.delete(diagram)
		.where(and(eq(diagram.id, id), canAccess(userId, 'delete')))
		.returning()
		.get();

	if (target) announce(target, [target.ownerId, ...editors]);
	return target;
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

function editorIds(diagramId: string): string[] {
	return db
		.select({ id: diagramEditor.userId })
		.from(diagramEditor)
		.where(eq(diagramEditor.diagramId, diagramId))
		.all()
		.map((e) => e.id);
}

const memberColumns = { id: user.id, name: user.name, email: user.email };

function membersOf(target: DiagramRecord): Member[] {
	const owner = db.select(memberColumns).from(user).where(eq(user.id, target.ownerId)).get()!;
	const editors = db
		.select(memberColumns)
		.from(diagramEditor)
		.innerJoin(user, eq(user.id, diagramEditor.userId))
		.where(eq(diagramEditor.diagramId, target.id))
		.orderBy(asc(diagramEditor.addedAt))
		.all();

	return [
		{ ...owner, role: 'owner' },
		...editors.map((editor) => ({ ...editor, role: 'editor' as const }))
	];
}

export type ShareError = { code: 'NOT_FOUND' | 'NO_ACCOUNT' | 'OWNER'; message: string };

/** Makes the account with `email` an editor of the diagram; adding an existing editor again is a no-op. */
export function addEditor(id: string, userId: string, email: string): ShareError | null {
	const target = getDiagram(id, userId, 'edit');
	if (!target) return { code: 'NOT_FOUND', message: 'Diagram not found' };

	const invitee = db
		.select({ id: user.id })
		.from(user)
		.where(eq(sql`lower(${user.email})`, email.toLowerCase()))
		.get();
	if (!invitee) return { code: 'NO_ACCOUNT', message: `No squim account uses ${email}` };
	if (invitee.id === target.ownerId)
		return { code: 'OWNER', message: 'The owner can already edit this diagram' };

	const { changes } = db
		.insert(diagramEditor)
		.select(
			db
				.select({
					diagramId: diagram.id,
					userId: sql<string>`${invitee.id}`.as('user_id'),
					addedAt: sql<string>`${new Date().toISOString()}`.as('added_at')
				})
				.from(diagram)
				.where(and(eq(diagram.id, id), canAccess(userId, 'edit')))
		)
		.onConflictDoNothing()
		.run();

	if (changes) announce(target);
	return null;
}

/** Takes `editorId`'s edit rights away; the owner has none to take, so they can never be removed. */
export function removeEditor(
	id: string,
	userId: string,
	editorId: string
): DiagramRecord | undefined {
	const target = getDiagram(id, userId, 'edit');
	if (!target) return undefined;

	const audience = [target.ownerId, ...editorIds(id)];
	const accessible = db
		.select({ id: diagram.id })
		.from(diagram)
		.where(and(eq(diagram.id, id), canAccess(userId, 'edit')));
	const removed = db
		.delete(diagramEditor)
		.where(
			and(
				eq(diagramEditor.diagramId, id),
				eq(diagramEditor.userId, editorId),
				inArray(diagramEditor.diagramId, accessible)
			)
		)
		.returning()
		.get();

	if (removed) announce(target, audience);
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

export function getSnapshot(target: DiagramRecord | undefined, n?: number): DiagramSnapshot | null {
	const found = target && getRevision(target, n);
	return target && found ? toSnapshot(target, found) : null;
}

/** The latest revision as `userId` may see it, or `null` when they can't view the diagram. */
export function viewDiagram(id: string, userId: string | undefined): DiagramView | null {
	const target = getDiagram(id, userId, 'view');
	const snapshot = getSnapshot(target);
	if (!target || !snapshot) return null;

	const canEdit = !!getDiagram(id, userId, 'edit');
	return {
		...snapshot,
		public: target.public,
		canEdit,
		canDelete: !!getDiagram(id, userId, 'delete'),
		members: canEdit ? membersOf(target) : []
	};
}

export type DiagramSummary = DiagramSnapshot & { at: string; sharedBy: string | null };

export function listSummaries(userId: string): DiagramSummary[] {
	return listDiagrams(userId).map(({ diagram, latest, sharedBy }) => ({
		...toSnapshot(diagram, latest),
		at: latest.at,
		sharedBy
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

	announce(created);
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

	// Checked after the async layout so two concurrent edits can't both land on the same base,
	// and an editor removed or a diagram deleted meanwhile saves nothing.
	const current = getDiagram(target.id, userId, 'edit') && getRevision(target);
	if (!current) {
		return {
			status: 'error',
			code: 'NOT_FOUND',
			message: `Diagram "${target.id}" was deleted, or your access to it removed, while this edit was being saved.`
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

type Change = { diagram: DiagramRecord; audience: string[] };

/** `audience` is everyone whose access the change concerns, so their overviews refresh. */
function announce(target: DiagramRecord, audience = [target.ownerId, ...editorIds(target.id)]) {
	events.dispatchEvent(
		new CustomEvent<Change>('change', { detail: { diagram: target, audience } })
	);
}

export type ChangeFilter = { id: string } | { userId: string };

/**
 * Resolves with the changed diagram once one matching `filter` changes, is deleted or gains or loses an editor,
 * or with `undefined` once `signal` aborts, so a watcher that stops waiting never leaves a rejection unhandled.
 */
export function nextChange(
	filter: ChangeFilter,
	signal?: AbortSignal
): Promise<DiagramRecord | undefined> {
	return new Promise((resolve) => {
		const onChange = (event: Event) => {
			const { diagram, audience } = (event as CustomEvent<Change>).detail;
			const matches = 'id' in filter ? diagram.id === filter.id : audience.includes(filter.userId);
			if (!matches) return;

			cleanup();
			resolve(diagram);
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
