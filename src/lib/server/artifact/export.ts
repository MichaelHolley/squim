import { strToU8, zipSync } from 'fflate';
import { renderSvg } from '#lib/server/diagram/export.js';
import { diagramSummaries } from '#lib/server/diagram/store.js';
import { listMarkdown } from '#lib/server/markdown/store.js';

/** Names each artifact by its key, appending the id to keys that differ only in case. */
function fileNames(
	artifacts: { id: string; key: string }[]
): (artifact: { id: string; key: string }) => string {
	const keyCounts = new Map<string, number>();
	for (const { key } of artifacts) {
		const folded = key.toLowerCase();
		keyCounts.set(folded, (keyCounts.get(folded) ?? 0) + 1);
	}
	return ({ id, key }) => ((keyCounts.get(key.toLowerCase()) ?? 0) > 1 ? `${key}-${id}` : key);
}

/**
 * A zip with the latest revision of each of the user's artifacts: diagrams as `<key>.svg` and `<key>.json`,
 * documents as `<key>.md`. Names are made unique per kind, since macOS and Windows unzip case-insensitively.
 */
export function exportArtifacts(userId: string): Uint8Array<ArrayBuffer> {
	const diagrams = diagramSummaries(userId);
	const diagramName = fileNames(diagrams);
	const documents = listMarkdown(userId).map(({ artifact, latest }) => ({
		id: artifact.id,
		key: artifact.key,
		body: latest.body
	}));
	const documentName = fileNames(documents);

	const files = [
		...diagrams.flatMap((diagram) => {
			const { id, key, title, n, at, message, scene, layout } = diagram;
			const data = { id, key, title, revision: n, at, message, scene, layout };
			const name = diagramName(diagram);

			return [
				[`${name}.svg`, strToU8(renderSvg(diagram))],
				[`${name}.json`, strToU8(JSON.stringify(data, null, '\t'))]
			] as const;
		}),
		...documents.map(
			(document) => [`${documentName(document)}.md`, strToU8(document.body)] as const
		)
	];

	return new Uint8Array(zipSync(Object.fromEntries(files)));
}
