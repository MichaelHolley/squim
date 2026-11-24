import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Diagram, DiagramSnapshot, IconGlyph, Revision, Scene } from '#lib/diagram/schema.js';
import { icons } from './icons.ts';
import { layoutScene } from './layout.ts';

const DATA_FILE = join(process.cwd(), '.data', 'diagrams.json');

type StoreState = {
	diagrams: Map<string, Diagram>;
	latestKey: string | undefined;
	events: EventTarget;
};

// Lives on globalThis so Vite HMR re-imports of this module don't wipe the diagrams.
const state: StoreState = ((globalThis as { __squimStore?: StoreState }).__squimStore ??=
	loadState());

function loadState(): StoreState {
	const diagrams = new Map<string, Diagram>();
	let latestKey: string | undefined;

	try {
		const saved = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as {
			diagrams: Diagram[];
			latestKey?: string;
		};
		for (const diagram of saved.diagrams) diagrams.set(diagram.key, diagram);
		latestKey = saved.latestKey;
	} catch {
		// No saved data yet.
	}

	return { diagrams, latestKey, events: new EventTarget() };
}

function persist() {
	mkdirSync(dirname(DATA_FILE), { recursive: true });
	writeFileSync(
		DATA_FILE,
		JSON.stringify({ latestKey: state.latestKey, diagrams: [...state.diagrams.values()] })
	);
}

function latestRevision(diagram: Diagram): Revision {
	return diagram.revisions[diagram.revisions.length - 1];
}

export type CommitResult =
	| { status: 'saved'; diagram: Diagram; revision: Revision }
	| { status: 'noop' | 'existing'; diagram: Diagram; revision: Revision }
	| { status: 'error'; code: 'NOT_FOUND' | 'KEY_EXISTS' | 'REVISION_CONFLICT'; message: string };

export function listDiagrams(query?: string): Diagram[] {
	const needle = query?.toLowerCase();

	return [...state.diagrams.values()]
		.filter(
			(d) =>
				!needle ||
				d.key.toLowerCase().includes(needle) ||
				latestRevision(d).scene.title.toLowerCase().includes(needle)
		)
		.sort((a, b) => latestRevision(b).at.localeCompare(latestRevision(a).at));
}

export function getDiagram(key: string): Diagram | undefined {
	return state.diagrams.get(key);
}

function glyphsFor(scene: Scene): Record<string, IconGlyph> {
	const used = scene.nodes.flatMap((n) => (n.icon && icons[n.icon] ? [n.icon] : []));
	return Object.fromEntries(used.map((key) => [key, icons[key]]));
}

export function getSnapshot(key: string | undefined, n?: number): DiagramSnapshot | null {
	const diagram = key ? state.diagrams.get(key) : undefined;
	if (!diagram) return null;

	const revision = n ? diagram.revisions.find((r) => r.n === n) : latestRevision(diagram);
	if (!revision) return null;

	return {
		key: diagram.key,
		n: revision.n,
		title: revision.scene.title,
		scene: revision.scene,
		layout: revision.layout,
		icons: glyphsFor(revision.scene)
	};
}

export type DiagramSummary = DiagramSnapshot & { at: string; revisionCount: number };

export function listSummaries(): DiagramSummary[] {
	return listDiagrams().map((diagram) => {
		return {
			...getSnapshot(diagram.key)!,
			at: latestRevision(diagram).at,
			revisionCount: diagram.revisions.length
		};
	});
}

export function getLatestKey(): string | undefined {
	return state.latestKey;
}

export async function createDiagram(
	key: string,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const existing = state.diagrams.get(key);
	if (existing) {
		const revision = latestRevision(existing);
		return JSON.stringify(revision.scene) === JSON.stringify(scene)
			? { status: 'existing', diagram: existing, revision }
			: {
					status: 'error',
					code: 'KEY_EXISTS',
					message: `A diagram with key "${key}" already exists. Use diagram_get and diagram_edit, or pick another key.`
				};
	}

	const layout = await layoutScene(scene);
	if (state.diagrams.has(key)) return createDiagram(key, message, scene);

	const now = new Date().toISOString();
	const revision: Revision = { n: 1, at: now, message, scene, layout };
	const diagram: Diagram = { key, createdAt: now, revisions: [revision] };
	state.diagrams.set(key, diagram);
	announce(key);

	return { status: 'saved', diagram, revision };
}

export async function commitRevision(
	key: string,
	baseRevision: number,
	message: string,
	scene: Scene
): Promise<CommitResult> {
	const diagram = state.diagrams.get(key);
	if (!diagram) {
		return { status: 'error', code: 'NOT_FOUND', message: `No diagram with key "${key}"` };
	}

	const base = latestRevision(diagram);
	if (JSON.stringify(base.scene) === JSON.stringify(scene)) {
		return { status: 'noop', diagram, revision: base };
	}

	const layout = await layoutScene(scene);

	// Checked after the async layout so two concurrent edits can't both land on the same base.
	const current = latestRevision(diagram);
	if (current.n !== baseRevision) {
		return {
			status: 'error',
			code: 'REVISION_CONFLICT',
			message: `baseRevision is ${baseRevision} but the diagram is at revision ${current.n}. Call diagram_get and reapply your ops.`
		};
	}

	const revision: Revision = {
		n: current.n + 1,
		at: new Date().toISOString(),
		message,
		scene,
		layout
	};
	diagram.revisions.push(revision);
	announce(key);

	return { status: 'saved', diagram, revision };
}

function announce(key: string) {
	state.latestKey = key;
	persist();
	state.events.dispatchEvent(new CustomEvent('change', { detail: key }));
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
			state.events.removeEventListener('change', onChange);
			signal?.removeEventListener('abort', onAbort);
		};

		state.events.addEventListener('change', onChange);
		signal?.addEventListener('abort', onAbort);
	});
}
