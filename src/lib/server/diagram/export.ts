import { render } from 'svelte/server';
import type { DiagramSnapshot } from '#lib/diagram/schema.js';
import { metrics } from '#lib/diagram/theme.js';
import DiagramSvg from '#lib/components/canvas/DiagramSvg.svelte';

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
