import type { Change } from './diff.ts';
import type { Tone } from './schema.ts';

export type Color = { light: string; dark: string };

const color = (light: string, dark: string): Color => ({ light, dark });

export const tones: Record<Tone, { fill: Color; stroke: Color; text: Color; accent: Color }> = {
	neutral: {
		fill: color('#ffffff', '#252d38'),
		stroke: color('#cbd5e1', '#414b5a'),
		text: color('#0f172a', '#f1f5f9'),
		accent: color('#64748b', '#94a3b8')
	},
	blue: {
		fill: color('#eff6ff', '#223554'),
		stroke: color('#93c5fd', '#2d579b'),
		text: color('#1e3a8a', '#dbeafe'),
		accent: color('#3b82f6', '#60a5fa')
	},
	green: {
		fill: color('#ecfdf5', '#1d4335'),
		stroke: color('#86efac', '#1f7c47'),
		text: color('#14532d', '#dcfce7'),
		accent: color('#22c55e', '#4ade80')
	},
	amber: {
		fill: color('#fffbeb', '#473b25'),
		stroke: color('#fcd34d', '#936619'),
		text: color('#78350f', '#fef3c7'),
		accent: color('#f59e0b', '#fbbf24')
	},
	rose: {
		fill: color('#fff1f2', '#472835'),
		stroke: color('#fda4af', '#933247'),
		text: color('#881337', '#ffe4e6'),
		accent: color('#f43f5e', '#fb7185')
	},
	violet: {
		fill: color('#f5f3ff', '#322e54'),
		stroke: color('#c4b5fd', '#59429b'),
		text: color('#4c1d95', '#ede9fe'),
		accent: color('#8b5cf6', '#a78bfa')
	}
};

export const edgeColor = color('#94a3b8', '#5f6b7c');
export const edgeHighlightColor = color('#2563eb', '#60a5fa');
export const edgeLabelColor = color('#475569', '#cbd5e1');
export const edgeLabelFill = color('#ffffff', '#1e252e');
export const edgeLabelStroke = color('#e2e8f0', '#3e4855');
export const canvasColor = color('#ffffff', '#151a21');
export const shadowColor = color('#0f172a', '#000000');

export const changeColors: Record<Change, Color> = {
	added: color('#16a34a', '#4ade80'),
	changed: color('#d97706', '#fbbf24')
};

export const lightDark = ({ light, dark }: Color) => `light-dark(${light}, ${dark})`;

type PaintProperty = 'fill' | 'stroke' | 'flood-color';

/** Light attributes serve renderers without `light-dark()`; the style follows the page's `color-scheme`, so a standalone SVG stays light. */
export function paint(colors: Partial<Record<PaintProperty, Color>>) {
	const entries = Object.entries(colors).filter((entry): entry is [PaintProperty, Color] =>
		Boolean(entry[1])
	);

	return {
		...Object.fromEntries(entries.map(([property, { light }]) => [property, light])),
		style: entries.map(([property, value]) => `${property}: ${lightDark(value)}`).join('; ')
	};
}

export const fontFamily =
	'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const metrics = {
	labelSize: 14,
	labelLineHeight: 18,
	labelCharWidth: 7.6,
	descSize: 12,
	descLineHeight: 16,
	descCharWidth: 6.3,
	edgeLabelSize: 12,
	edgeLabelCharWidth: 6.6,
	padX: 18,
	padY: 14,
	minNodeWidth: 120,
	maxNodeWidth: 220,
	groupTitleHeight: 32,
	groupPad: 20,
	cylinderCap: 14,
	iconSize: 26,
	iconGap: 6,
	margin: 48
};

/** Greedy word wrap using the same per-character width estimate as the layout, so text fits the boxes it was sized for. */
export function wrapText(text: string, maxWidth: number, charWidth: number): string[] {
	const maxChars = Math.max(1, Math.floor(maxWidth / charWidth));
	const lines: string[] = [];
	let line = '';

	for (const word of text.split(/\s+/).filter(Boolean)) {
		const candidate = line ? `${line} ${word}` : word;
		if (candidate.length <= maxChars || !line) {
			line = candidate;
		} else {
			lines.push(line);
			line = word;
		}
	}
	if (line) lines.push(line);

	return lines;
}

export function iconHeight(icon: string | undefined): number {
	return icon ? metrics.iconSize + metrics.iconGap : 0;
}

export function shapeInset(shape: string): number {
	return shape === 'diamond' || shape === 'ellipse' ? 1.35 : 1;
}

export function textBlock(label: string, description: string | undefined) {
	const innerMax = metrics.maxNodeWidth - 2 * metrics.padX;
	const labelLines = wrapText(label, innerMax, metrics.labelCharWidth);
	const descLines = description ? wrapText(description, innerMax, metrics.descCharWidth) : [];

	const width = Math.max(
		...labelLines.map((l) => l.length * metrics.labelCharWidth),
		...descLines.map((l) => l.length * metrics.descCharWidth)
	);
	const height =
		labelLines.length * metrics.labelLineHeight +
		(descLines.length ? 4 + descLines.length * metrics.descLineHeight : 0);

	return { labelLines, descLines, width, height };
}
