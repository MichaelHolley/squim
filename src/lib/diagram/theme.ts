import type { Change } from './diff.ts';
import type { Tone } from './schema.ts';

export const tones: Record<Tone, { fill: string; stroke: string; text: string; accent: string }> = {
	neutral: { fill: '#ffffff', stroke: '#cbd5e1', text: '#0f172a', accent: '#64748b' },
	blue: { fill: '#eff6ff', stroke: '#93c5fd', text: '#1e3a8a', accent: '#3b82f6' },
	green: { fill: '#ecfdf5', stroke: '#86efac', text: '#14532d', accent: '#22c55e' },
	amber: { fill: '#fffbeb', stroke: '#fcd34d', text: '#78350f', accent: '#f59e0b' },
	rose: { fill: '#fff1f2', stroke: '#fda4af', text: '#881337', accent: '#f43f5e' },
	violet: { fill: '#f5f3ff', stroke: '#c4b5fd', text: '#4c1d95', accent: '#8b5cf6' }
};

export const edgeColor = '#94a3b8';
export const edgeHighlightColor = '#2563eb';
export const edgeLabelColor = '#475569';

export const changeColors: Record<Change, string> = { added: '#16a34a', changed: '#d97706' };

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
