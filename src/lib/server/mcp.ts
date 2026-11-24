import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { idSchema, opSchema, sceneSchema } from '#lib/diagram/schema.js';
import { applyOps, validateScene, type DiagramIssue } from './diagram/ops.ts';
import { renderSvg } from './diagram/export.ts';
import { toOutline } from './diagram/outline.ts';
import {
	commitRevision,
	createDiagram,
	getDiagram,
	getSnapshot,
	listDiagrams,
	type CommitResult
} from './diagram/store.ts';

const instructions = `Squim is a live diagram canvas. Every saved revision appears instantly, animated, in the user's browser.

Loop: diagram_find to reuse an existing diagram the user means → diagram_create only if nothing fits → diagram_get, then diagram_edit with baseRevision.

Layout is automatic: never think about coordinates. Describe structure, and pick meaning-carrying styles:
- shape: rect (component/service, default), pill (start/end, external actor), ellipse (state/concept), diamond (decision), cylinder (database/queue/storage), note (annotation)
- tone: neutral, blue, green, amber, rose, violet. Use tone for meaning (e.g. one per domain or layer), at most 3-4 per diagram; keep most nodes neutral.
- groups: put related nodes in a group (set node.parent to the group id); groups can nest.
- Keep labels short (1-4 words); put detail in description. Edge labels: a verb or protocol, 1-3 words.
- direction: RIGHT for pipelines/architecture, DOWN for hierarchies and flowcharts.`;

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const failure = (value: string) => ({ ...text(value), isError: true });

const formatIssues = (issues: DiagramIssue[]) =>
	issues
		.map((i) => `- ${i.code}${i.id ? ` (${i.id})` : ''}: ${i.message}. Fix: ${i.fix}`)
		.join('\n');

export function createMcpServer(origin: string): McpServer {
	const server = new McpServer({ name: 'squim', version: '0.0.1' }, { instructions });
	const canvasUrl = (key: string) => `${origin}/d/${key}`;

	const report = (result: CommitResult) => {
		if (result.status === 'error') return failure(`${result.code}: ${result.message}`);

		const headline = {
			saved: `Saved revision ${result.revision.n}.`,
			noop: `No changes; still at revision ${result.revision.n}.`,
			existing: `Diagram already exists with identical content (revision ${result.revision.n}).`
		}[result.status];

		return text(
			`${headline} Live canvas: ${canvasUrl(result.diagram.key)}\n\n${toOutline(result.diagram, result.revision)}`
		);
	};

	server.registerTool(
		'diagram_find',
		{
			title: 'Find diagrams',
			description:
				'List diagrams, most recently edited first. Optional query matches key or title, ignoring case.',
			inputSchema: { query: z.string().optional() }
		},
		({ query }) => {
			const found = listDiagrams(query);
			if (!found.length) return text('No diagrams found.');

			return text(
				found
					.map((d) => {
						const latest = d.revisions[d.revisions.length - 1];
						return `${d.key}: "${latest.scene.title}" · revision ${latest.n} · ${latest.scene.nodes.length} nodes, ${latest.scene.edges.length} edges · ${canvasUrl(d.key)}`;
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
				'Create a new diagram from a full scene. key is a stable, unique slug like "payments-architecture". Retrying with the same key and scene is safe. Returns the outline and the live canvas URL — share the URL with the user.',
			inputSchema: {
				key: idSchema,
				message: z.string().max(200).describe('One-line description of this revision'),
				scene: sceneSchema
			}
		},
		async ({ key, message, scene }) => {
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
				key: idSchema,
				revision: z.number().int().positive().optional().describe('Defaults to the latest')
			}
		},
		({ key, revision }) => {
			const diagram = getDiagram(key);
			if (!diagram) return failure(`NOT_FOUND: No diagram with key "${key}"`);

			const target = revision
				? diagram.revisions.find((r) => r.n === revision)
				: diagram.revisions[diagram.revisions.length - 1];
			if (!target) return failure(`NOT_FOUND: Diagram "${key}" has no revision ${revision}`);

			return text(`Live canvas: ${canvasUrl(key)}\n\n${toOutline(diagram, target)}`);
		}
	);

	server.registerTool(
		'diagram_edit',
		{
			title: 'Edit diagram',
			description:
				'Apply ops in order and save one new revision. If any op fails, nothing is saved and every error is listed with a fix. removeNode also removes its edges; removeGroup moves its children to the parent group. Patches only change the given fields.',
			inputSchema: {
				key: idSchema,
				baseRevision: z.number().int().positive().describe('The revision your ops are based on'),
				message: z.string().max(200).describe('One-line description of this change'),
				ops: z.array(opSchema).min(1).max(200)
			}
		},
		async ({ key, baseRevision, message, ops }) => {
			const diagram = getDiagram(key);
			if (!diagram) return failure(`NOT_FOUND: No diagram with key "${key}"`);

			const latest = diagram.revisions[diagram.revisions.length - 1];
			if (latest.n !== baseRevision) {
				return failure(
					`REVISION_CONFLICT: baseRevision is ${baseRevision} but the diagram is at revision ${latest.n}. Current state:\n\n${toOutline(diagram, latest)}`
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
				key: idSchema,
				revision: z.number().int().positive().optional().describe('Defaults to the latest')
			}
		},
		({ key, revision }) => {
			const diagram = getSnapshot(key, revision);
			if (!diagram)
				return failure(`NOT_FOUND: No diagram "${key}" at revision ${revision ?? 'latest'}`);

			return text(
				`Download: ${origin}/d/${key}.svg?revision=${diagram.n}\n\n${renderSvg(diagram)}`
			);
		}
	);

	return server;
}
