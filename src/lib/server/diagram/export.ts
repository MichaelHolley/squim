import { zipSync, strToU8 } from 'fflate';
import { render } from 'svelte/server';
import type { DiagramSnapshot } from '#lib/diagram/schema.js';
import { metrics } from '#lib/diagram/theme.js';
import DiagramSvg from '#lib/components/canvas/DiagramSvg.svelte';
import { diagramSummaries } from './store.ts';

export function renderSvg(diagram: DiagramSnapshot): string {
	const width = diagram.layout.width + 2 * metrics.margin;
	const height = diagram.layout.height + 2 * metrics.margin;

	const { body } = render(DiagramSvg, {
		props: {
			diagram,
			width,
			height,
			viewBox: `${-metrics.margin} ${-metrics.margin} ${width} ${height}`
		}
	});

	// Hydration markers are meaningless outside the app.
	return `<?xml version="1.0" encoding="UTF-8"?>\n${body.replace(/<!--[\s\S]*?-->/g, '')}`;
}

/**
 * A zip with the latest revision of each of the user's diagrams, as `<key>.svg` and `<key>.json`.
 * Keys that differ only in case get their id appended, since macOS and Windows unzip case-insensitively.
 */
export function exportDiagrams(userId: string): Uint8Array<ArrayBuffer> {
	const diagrams = diagramSummaries(userId);

	const keyCounts = new Map<string, number>();
	for (const { key } of diagrams) {
		const folded = key.toLowerCase();
		keyCounts.set(folded, (keyCounts.get(folded) ?? 0) + 1);
	}

	const files = diagrams.flatMap((diagram) => {
		const { id, key, title, n, at, message, scene, layout } = diagram;
		const data = { id, key, title, revision: n, at, message, scene, layout };
		const name = (keyCounts.get(key.toLowerCase()) ?? 0) > 1 ? `${key}-${id}` : key;

		return [
			[`${name}.svg`, strToU8(renderSvg(diagram))],
			[`${name}.json`, strToU8(JSON.stringify(data, null, '\t'))]
		] as const;
	});

	return new Uint8Array(zipSync(Object.fromEntries(files)));
}
