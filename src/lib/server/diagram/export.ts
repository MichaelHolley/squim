import { zipSync, strToU8 } from 'fflate';
import { render } from 'svelte/server';
import type { DiagramSnapshot } from '#lib/diagram/schema.js';
import { metrics } from '#lib/diagram/theme.js';
import DiagramSvg from '#lib/components/canvas/DiagramSvg.svelte';
import { listSummaries } from './store.ts';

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

/** A zip with the latest revision of each of the user's diagrams, as `<key>.svg` and `<key>.json`. */
export function exportDiagrams(userId: string): Uint8Array<ArrayBuffer> {
	const files = listSummaries(userId).flatMap((diagram) => {
		const { id, key, title, n, at, message, scene, layout } = diagram;
		const data = { id, key, title, revision: n, at, message, scene, layout };

		return [
			[`${key}.svg`, strToU8(renderSvg(diagram))],
			[`${key}.json`, strToU8(JSON.stringify(data, null, '\t'))]
		] as const;
	});

	return new Uint8Array(zipSync(Object.fromEntries(files)));
}
