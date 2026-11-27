import { and, count, desc, eq, max } from 'drizzle-orm';
import type { DiagramSnapshot, IconGlyph, Revision, Scene } from '#lib/diagram/schema.js';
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

export type CommitResult =
	| { status: 'saved' | 'noop' | 'existing'; key: string; revision: Revision }
	| { status: 'error'; code: 'NOT_FOUND' | 'KEY_EXISTS' | 'REVISION_CONFLICT'; message: string };

export type DiagramListing = { key: string; latest: Revision; revisionCount: number };

export function listDiagrams(query?: string): DiagramListing[] {
	const stats = db
		.select({
			diagramKey: revision.diagramKey,
			latestN: max(revision.n).as('latest_n'),
			revisionCount: count().as('revision_count')
		})
		.from(revision)
		.groupBy(revision.diagramKey)
		.as('stats');

	const rows = db
		.select({ key: revision.diagramKey, revisionCount: stats.revisionCount, ...revisionColumns })
		.from(revision)
		.innerJoin(stats, and(eq(revision.diagramKey, stats.diagramKey), eq(revision.n, stats.latestN)))
		.orderBy(desc(revision.at))
		.all();

	const needle = query?.toLowerCase();

	return rows
		.map(({ key, revisionCount, ...latest }) => ({ key, revisionCount, latest }))
		.filter(
			(d) =>
				!needle ||
				d.key.toLowerCase().includes(needle) ||
				d.latest.scene.title.toLowerCase().includes(needle)
		);
}

/** Returns revision `n` of the diagram, or its latest revision when `n` is omitted. */
export function getRevision(key: string, n?: number): Revision | undefined {
	return db
		.select(revisionColumns)
		.from(revision)
		.where(and(eq(revision.diagramKey, key), n ? eq(revision.n, n) : undefined))
		.orderBy(desc(revision.n))
		.limit(1)
		.get();
}

function glyphsFor(scene: Scene): Record<string, IconGlyph> {
	const used = scene.nodes.flatMap((n) => (n.icon && icons[n.icon] ? [n.icon] : []));
	return Object.fromEntries(used.map((key) => [key, icons[key]]));
}

function toSnapshot(key: string, revision: Revision): DiagramSnapshot {
	return {
		key,
		n: revision.n,
		title: revision.scene.title,
		scene: revision.scene,
		layout: revision.layout,
		icons: glyphsFor(revision.scene)
	};
}

export function getSnapshot(key: string | undefined, n?: number): DiagramSnapshot | null {
	const found = key ? getRevision(key, n) : undefined;
	return key && found ? toSnapshot(key, found) : null;
}

export type DiagramSummary = DiagramSnapshot & { at: string; revisionCount: number };

export function listSummaries(): DiagramSummary[] {
	return listDiagrams().map(({ key, latest, revisionCount }) => ({
		...toSnapshot(key, latest),
		at: latest.at,
		revisionCount
	}));
}

export function getLatestKey(): string | undefined {
	return db
		.select({ key: revision.diagramKey })
		.from(revision)
		.orderBy(desc(revision.at))
		.limit(1)
		.get()?.key;
}

const sameScene = (a: Scene, b: Scene) => JSON.stringify(a) === JSON.stringify(b);

export async function createDiagram(
	key: string,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const existing = getRevision(key);
	if (existing) {
		return sameScene(existing.scene, scene)
			? { status: 'existing', key, revision: existing }
			: {
					status: 'error',
					code: 'KEY_EXISTS',
					message: `A diagram with key "${key}" already exists. Use diagram_get and diagram_edit, or pick another key.`
				};
	}

	const layout = await layoutScene(scene);
	const now = new Date().toISOString();
	const created: Revision = { n: 1, at: now, message, scene, layout };

	// Inserted after the async layout, so a concurrent create of the same key may have won meanwhile.
	const inserted = db.transaction((tx) => {
		const { changes } = tx
			.insert(diagram)
			.values({ key, createdAt: now })
			.onConflictDoNothing()
			.run();
		if (changes)
			tx.insert(revision)
				.values({ diagramKey: key, ...created })
				.run();
		return changes > 0;
	});
	if (!inserted) return createDiagram(key, message, scene);

	announce(key);
	return { status: 'saved', key, revision: created };
}

export async function commitRevision(
	key: string,
	baseRevision: number,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const base = getRevision(key);
	if (!base) {
		return { status: 'error', code: 'NOT_FOUND', message: `No diagram with key "${key}"` };
	}
	if (sameScene(base.scene, scene)) return { status: 'noop', key, revision: base };

	const layout = await layoutScene(scene);

	// Checked after the async layout so two concurrent edits can't both land on the same base.
	const current = getRevision(key)!;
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
		.values({ diagramKey: key, ...saved })
		.run();

	announce(key);
	return { status: 'saved', key, revision: saved };
}

function announce(key: string) {
	events.dispatchEvent(new CustomEvent('change', { detail: key }));
}

/** Resolves with the changed key once a diagram matching `key` (or any, for '*') gets a new revision. */
export function nextChange(key: string | '*', signal?: AbortSignal): Promise<string> {
	return new Promise((resolve, reject) => {
		const onChange = (event: Event) => {
			const changed = (event as CustomEvent<string>).detail;
			if (key !== '*' && changed !== key) return;

			cleanup();
			resolve(changed);
		};
		const onAbort = () => {
			cleanup();
			reject(signal?.reason);
		};
		const cleanup = () => {
			events.removeEventListener('change', onChange);
			signal?.removeEventListener('abort', onAbort);
		};

		events.addEventListener('change', onChange);
		signal?.addEventListener('abort', onAbort);
	});
}
