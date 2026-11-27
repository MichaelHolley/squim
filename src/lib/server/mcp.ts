import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { idSchema, opSchema, sceneSchema } from '#lib/diagram/schema.js';
import { applyOps, validateScene, type DiagramIssue } from './diagram/ops.ts';
import { renderSvg } from './diagram/export.ts';
import { toOutline } from './diagram/outline.ts';
import {
	commitRevision,
	createDiagram,
	getRevision,
	getSnapshot,
	listDiagrams,
	type CommitResult
} from './diagram/store.ts';

const instructions = `Squim is a live diagram canvas. Every saved revision appears instantly, animated, in the user's browser.

Loop: diagram_find to reuse an existing diagram the user means → diagram_create only if nothing fits → diagram_get, then diagram_edit with baseRevision.

Layout is automatic: never think about coordinates. Describe structure (nodes, nested groups, edges) and pick shapes, tones and styles for their meaning; the tool schemas describe each option.`;

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const failure = (value: string) => ({ ...text(value), isError: true });

const keySchema = idSchema.describe('Diagram slug, e.g. "payments-architecture"');

/** Diagrams are served at `/<key>`, so these keys would be shadowed by squim's own routes. */
export const reservedKeys = ['api', 'mcp', 'sign-in', 'sign-up'];
const revisionSchema = z.number().int().positive();

const formatIssues = (issues: DiagramIssue[]) =>
	issues
		.map((i) => `- ${i.code}${i.id ? ` (${i.id})` : ''}: ${i.message}. Fix: ${i.fix}`)
		.join('\n');

export function createMcpServer(origin: string): McpServer {
	const server = new McpServer({ name: 'squim', version: '0.0.1' }, { instructions });
	const canvasUrl = (key: string) => `${origin}/${key}`;

	const report = (result: CommitResult) => {
		if (result.status === 'error') return failure(`${result.code}: ${result.message}`);

		const headline = {
			saved: `Saved revision ${result.revision.n}.`,
			noop: `No changes; still at revision ${result.revision.n}.`,
			existing: `Diagram already exists with identical content (revision ${result.revision.n}).`
		}[result.status];

		return text(
			`${headline} Live canvas: ${canvasUrl(result.key)}\n\n${toOutline(result.key, result.revision)}`
		);
	};

	server.registerTool(
		'diagram_find',
		{
			title: 'Find diagrams',
			description:
				'List diagrams, most recently edited first. Optional query matches key or title, ignoring case.',
			inputSchema: {
				query: z
					.string()
					.optional()
					.describe('Text to match against key or title; omit to list all')
			}
		},
		({ query }) => {
			const found = listDiagrams(query);
			if (!found.length) return text('No diagrams found.');

			return text(
				found
					.map(({ key, latest }) => {
						return `${key}: "${latest.scene.title}" · revision ${latest.n} · ${latest.scene.nodes.length} nodes, ${latest.scene.edges.length} edges · ${canvasUrl(key)}`;
					})
					.join('\n')
			);
		}
	);

	server.registerTool(
		'diagram_create',
		{
			title: 'Create diagram',
			description:
				'Create a new diagram from a full scene. Retrying with the same key and scene is safe. Returns the outline and the live canvas URL — share the URL with the user.',
			inputSchema: {
				key: keySchema.describe(
					`Stable, unique diagram slug, e.g. "payments-architecture". Not one of: ${reservedKeys.join(', ')}`
				),
				message: z.string().max(200).describe('One-line description of this revision'),
				scene: sceneSchema
			}
		},
		async ({ key, message, scene }) => {
			if (reservedKeys.includes(key.toLowerCase())) {
				return failure(`KEY_RESERVED: "${key}" is a squim page URL. Pick another key.`);
			}

			const issues = validateScene(scene);
			if (issues.length) return failure(`Nothing saved.\n${formatIssues(issues)}`);

			return report(await createDiagram(key, message, scene));
		}
	);

	server.registerTool(
		'diagram_get',
		{
			title: 'Get diagram',
			description:
				'Read a diagram as an outline: header with the current revision, groups with their nested nodes, then edges as "id: from -> to". Use the revision number as baseRevision for diagram_edit.',
			inputSchema: {
				key: keySchema,
				revision: revisionSchema.optional().describe('Defaults to the latest')
			}
		},
		({ key, revision }) => {
			const latest = getRevision(key);
			if (!latest) return failure(`NOT_FOUND: No diagram with key "${key}"`);

			const target = revision ? getRevision(key, revision) : latest;
			if (!target) return failure(`NOT_FOUND: Diagram "${key}" has no revision ${revision}`);

			return text(`Live canvas: ${canvasUrl(key)}\n\n${toOutline(key, target)}`);
		}
	);

	server.registerTool(
		'diagram_edit',
		{
			title: 'Edit diagram',
			description:
				'Apply ops in order and save one new revision. If any op fails, nothing is saved and every error is listed with a fix.',
			inputSchema: {
				key: keySchema,
				baseRevision: revisionSchema.describe(
					'The revision your ops are based on, from diagram_get or the last save'
				),
				message: z.string().max(200).describe('One-line description of this change'),
				ops: z
					.array(opSchema)
					.min(1)
					.max(200)
					.describe('Applied in order. update* patches only change the fields they send')
			}
		},
		async ({ key, baseRevision, message, ops }) => {
			const latest = getRevision(key);
			if (!latest) return failure(`NOT_FOUND: No diagram with key "${key}"`);

			if (latest.n !== baseRevision) {
				return failure(
					`REVISION_CONFLICT: baseRevision is ${baseRevision} but the diagram is at revision ${latest.n}. Current state:\n\n${toOutline(key, latest)}`
				);
			}

			const result = applyOps(latest.scene, ops);
			if (!result.scene) return failure(`Nothing saved.\n${formatIssues(result.errors)}`);

			return report(await commitRevision(key, baseRevision, message, result.scene));
		}
	);

	server.registerTool(
		'diagram_export',
		{
			title: 'Export diagram as SVG',
			description:
				'Render a diagram as a standalone SVG document. Returns the download URL and the SVG markup; write the markup to a .svg file to save it.',
			inputSchema: {
				key: keySchema,
				revision: revisionSchema.optional().describe('Defaults to the latest')
			}
		},
		({ key, revision }) => {
			const diagram = getSnapshot(key, revision);
			if (!diagram)
				return failure(`NOT_FOUND: No diagram "${key}" at revision ${revision ?? 'latest'}`);

			return text(`Download: ${origin}/${key}.svg?revision=${diagram.n}\n\n${renderSvg(diagram)}`);
		}
	);

	return server;
}
