import type { Point } from './schema.js';

export function roundedPath(points: Point[], radius = 10): string {
	if (points.length < 2) return '';

	let d = `M ${points[0].x} ${points[0].y}`;

	for (let i = 1; i < points.length - 1; i++) {
		const prev = points[i - 1];
		const corner = points[i];
		const next = points[i + 1];
		const r = Math.min(
			radius,
			Math.hypot(corner.x - prev.x, corner.y - prev.y) / 2,
			Math.hypot(next.x - corner.x, next.y - corner.y) / 2
		);

		const before = towards(corner, prev, r);
		const after = towards(corner, next, r);
		d += ` L ${before.x} ${before.y} Q ${corner.x} ${corner.y} ${after.x} ${after.y}`;
	}

	const last = points[points.length - 1];
	return `${d} L ${last.x} ${last.y}`;
}

function towards(from: Point, to: Point, distance: number): Point {
	const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
	return {
		x: from.x + ((to.x - from.x) / length) * distance,
		y: from.y + ((to.y - from.y) / length) * distance
	};
}

/** Tween interpolator for edge routes; routes with a different number of bends can't be morphed, so they snap. */
export function interpolatePoints(a: Point[], b: Point[]) {
	if (a.length !== b.length) return () => b;

	return (t: number) =>
		b.map((p, i) => ({ x: a[i].x + (p.x - a[i].x) * t, y: a[i].y + (p.y - a[i].y) * t }));
}
