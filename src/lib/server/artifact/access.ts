import { and, asc, eq, exists, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import type { ArtifactKind, Editing, Person } from '#lib/artifact/schema.js';
import { db } from '#lib/server/db/index.js';
import { artifact, artifactEditor, user } from '#lib/server/db/schema.js';

// Lives on globalThis so Vite HMR re-imports of this module keep notifying existing watchers.
const events: EventTarget = ((globalThis as { __squimEvents?: EventTarget }).__squimEvents ??=
	new EventTarget());

export type ArtifactRecord = typeof artifact.$inferSelect;

export type Access = 'view' | 'history' | 'edit' | 'delete';

export type CommitResult<R> =
	| { status: 'saved' | 'noop' | 'existing'; artifact: ArtifactRecord; revision: R }
	| { status: 'error'; code: 'KEY_EXISTS' | 'REVISION_CONFLICT' | 'NOT_FOUND'; message: string };

/**
 * The single rule for who may do what with an artifact. `view` is its latest revision, open to anyone once
 * it is public; earlier revisions, edits, visibility and editors stay with the owner and editors, and
 * deletion with the owner alone.
 */
export function canAccess(userId: string | undefined, access: Access): SQL {
	if (!userId) return access === 'view' ? eq(artifact.public, true) : sql`0`;

	const owns = eq(artifact.ownerId, userId);
	if (access === 'delete') return owns;

	const edits = inArray(
		artifact.id,
		db
			.select({ id: artifactEditor.artifactId })
			.from(artifactEditor)
			.where(eq(artifactEditor.userId, userId))
	);
	return access === 'view' ? or(owns, edits, eq(artifact.public, true))! : or(owns, edits)!;
}

export function getArtifact(
	id: string,
	userId: string | undefined,
	access: Access,
	kind?: ArtifactKind
): ArtifactRecord | undefined {
	return db
		.select()
		.from(artifact)
		.where(and(eq(artifact.id, id), canAccess(userId, access), kind && eq(artifact.kind, kind)))
		.get();
}

/** The artifact of `kind` that `userId` owns under `key`. */
export function findArtifact(
	userId: string,
	kind: ArtifactKind,
	key: string
): ArtifactRecord | undefined {
	return db
		.select()
		.from(artifact)
		.where(and(eq(artifact.ownerId, userId), eq(artifact.kind, kind), eq(artifact.key, key)))
		.get();
}

const personColumns = { id: user.id, name: user.name, email: user.email };

/** Editors in the order they were added. */
export function editorsOf(id: string): Person[] {
	return (
		db
			.select(personColumns)
			.from(artifactEditor)
			.innerJoin(user, eq(user.id, artifactEditor.userId))
			.where(eq(artifactEditor.artifactId, id))
			// rowid breaks ties between editors added within the same millisecond.
			.orderBy(asc(artifactEditor.addedAt), sql`${artifactEditor}.rowid`)
			.all()
	);
}

/** The owner's name when `userId` edits the artifact without owning it, otherwise `null`. */
export function sharedBy(id: string, userId: string): string | null {
	const found = db
		.select({ ownerId: artifact.ownerId, name: user.name })
		.from(artifact)
		.innerJoin(user, eq(user.id, artifact.ownerId))
		.where(and(eq(artifact.id, id), canAccess(userId, 'history')))
		.get();
	return found && found.ownerId !== userId ? found.name : null;
}

export function ownerOf(target: ArtifactRecord): Person {
	return db.select(personColumns).from(user).where(eq(user.id, target.ownerId)).get()!;
}

/** The owner and editors, who are told about every change, including one that ends their access. */
export function membersOf(id: string): string[] {
	const owner = db.select({ id: artifact.ownerId }).from(artifact).where(eq(artifact.id, id)).get();
	const editors = db
		.select({ id: artifactEditor.userId })
		.from(artifactEditor)
		.where(eq(artifactEditor.artifactId, id))
		.all();

	return [owner, ...editors].flatMap((member) => (member ? [member.id] : []));
}

/** What an owner or editor sees beyond the content, or `null` for anyone who can only view. */
export function editingOf(target: ArtifactRecord, userId: string | undefined): Editing | null {
	if (!getArtifact(target.id, userId, 'edit')) return null;

	return {
		canEdit: true,
		canDelete: Boolean(getArtifact(target.id, userId, 'delete')),
		owner: ownerOf(target),
		editors: editorsOf(target.id)
	};
}

export function deleteArtifact(id: string, userId: string): ArtifactRecord | undefined {
	const audience = membersOf(id);
	const target = db
		.delete(artifact)
		.where(and(eq(artifact.id, id), canAccess(userId, 'delete')))
		.returning()
		.get();

	if (target) announce(target.id, audience);
	return target;
}

export function deleteAllArtifacts(userId: string): ArtifactRecord[] {
	const owned = db
		.select({ id: artifact.id })
		.from(artifact)
		.where(canAccess(userId, 'delete'))
		.all();
	const audiences = new Map(owned.map(({ id }) => [id, membersOf(id)]));
	const removed = db.delete(artifact).where(canAccess(userId, 'delete')).returning().all();

	removed.forEach((target) => announce(target.id, audiences.get(target.id)));
	return removed;
}

export type AddEditorResult = 'ok' | 'NOT_FOUND' | 'NO_ACCOUNT';

/** Makes the account with `email` an editor. Adding the owner or an existing editor changes nothing. */
export function addEditor(id: string, userId: string, email: string): AddEditorResult {
	if (!getArtifact(id, userId, 'edit')) return 'NOT_FOUND';

	const editor = db
		.select({ id: user.id })
		.from(user)
		.where(sql`lower(${user.email}) = ${email.toLowerCase()}`)
		.get();
	if (!editor) return 'NO_ACCOUNT';

	const { changes } = db
		.insert(artifactEditor)
		.select(
			db
				.select({
					artifactId: artifact.id,
					userId: sql<string>`${editor.id}`.as('user_id'),
					addedAt: sql<string>`${new Date().toISOString()}`.as('added_at')
				})
				.from(artifact)
				.where(and(eq(artifact.id, id), canAccess(userId, 'edit'), ne(artifact.ownerId, editor.id)))
		)
		.onConflictDoNothing()
		.run();

	if (changes) announce(id);
	return 'ok';
}

/** Removes an editor, returning `false` when `userId` can't edit the artifact. The owner can't be removed. */
export function removeEditor(id: string, userId: string, editorId: string): boolean {
	if (!getArtifact(id, userId, 'edit')) return false;

	const audience = membersOf(id);
	const { changes } = db
		.delete(artifactEditor)
		.where(
			and(
				eq(artifactEditor.artifactId, id),
				eq(artifactEditor.userId, editorId),
				exists(
					db
						.select({ one: sql`1` })
						.from(artifact)
						.where(and(eq(artifact.id, id), canAccess(userId, 'edit')))
				)
			)
		)
		.run();

	if (changes) announce(id, audience);
	return true;
}

/** Ends `userId`'s access to every artifact they edit but don't own. */
export function leaveSharedArtifacts(userId: string) {
	const shared = db
		.select({ id: artifactEditor.artifactId })
		.from(artifactEditor)
		.where(eq(artifactEditor.userId, userId))
		.all();

	for (const { id } of shared) removeEditor(id, userId, userId);
}

function freeKey(userId: string, kind: ArtifactKind, key: string): string {
	let candidate = key;
	for (let n = 2; findArtifact(userId, kind, candidate); n++) candidate = `${key}-${n}`;
	return candidate;
}

/**
 * Passes every artifact `userId` owns that has editors to the editor added first, who stops being an editor.
 * A key the heir already uses for the same kind gets a numeric suffix.
 */
export function passOnSharedArtifacts(userId: string) {
	const owned = db.select().from(artifact).where(canAccess(userId, 'delete')).all();

	for (const target of owned) {
		const [heir] = editorsOf(target.id);
		if (!heir) continue;

		const audience = membersOf(target.id);
		db.delete(artifactEditor)
			.where(and(eq(artifactEditor.artifactId, target.id), eq(artifactEditor.userId, heir.id)))
			.run();
		db.update(artifact)
			.set({ ownerId: heir.id, key: freeKey(heir.id, target.kind, target.key) })
			.where(and(eq(artifact.id, target.id), canAccess(userId, 'delete')))
			.run();
		announce(target.id, audience);
	}
}

export function setVisibility(
	id: string,
	userId: string,
	isPublic: boolean
): ArtifactRecord | undefined {
	const target = db
		.update(artifact)
		.set({ public: isPublic })
		.where(and(eq(artifact.id, id), canAccess(userId, 'edit')))
		.returning()
		.get();

	if (target) announce(target.id);
	return target;
}

/** A change to artifact `id`, with the users who could edit it before or after. */
export type ArtifactChange = { id: string; audience: string[] };

export function announce(id: string, audience = membersOf(id)) {
	events.dispatchEvent(new CustomEvent<ArtifactChange>('change', { detail: { id, audience } }));
}

export type ChangeFilter = { id: string } | { userId: string };

/**
 * Resolves with the change once an artifact matching `filter` changes or is deleted, or with `undefined`
 * once `signal` aborts, so a watcher that stops waiting never leaves a rejection unhandled.
 */
export function nextChange(
	filter: ChangeFilter,
	signal?: AbortSignal
): Promise<ArtifactChange | undefined> {
	return new Promise((resolve) => {
		const onChange = (event: Event) => {
			const changed = (event as CustomEvent<ArtifactChange>).detail;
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
