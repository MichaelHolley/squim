import { getRequestEvent, query } from '$app/server';
import { z } from 'zod';
import { getLatestKey, getSnapshot, listSummaries, nextChange } from '#lib/server/diagram/store.js';

export const watchDiagram = query.live(z.string(), async function* (key) {
	const { signal } = getRequestEvent().request;

	yield getSnapshot(key);
	while (!signal.aborted) {
		await nextChange(key, signal);
		yield getSnapshot(key);
	}
});

export const watchLatest = query.live(async function* () {
	const { signal } = getRequestEvent().request;

	yield getSnapshot(getLatestKey());
	while (!signal.aborted) {
		yield getSnapshot(await nextChange('*', signal));
	}
});

export const watchDiagrams = query.live(async function* () {
	const { signal } = getRequestEvent().request;

	yield listSummaries();
	while (!signal.aborted) {
		await nextChange('*', signal);
		yield listSummaries();
	}
});
