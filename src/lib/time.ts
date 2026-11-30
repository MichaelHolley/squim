const units = [
	['day', 86_400_000],
	['hour', 3_600_000],
	['minute', 60_000]
] as const;
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function age(iso: string) {
	const elapsed = Date.parse(iso) - Date.now();
	for (const [unit, ms] of units) {
		if (Math.abs(elapsed) >= ms) return relative.format(Math.round(elapsed / ms), unit);
	}
	return 'just now';
}
