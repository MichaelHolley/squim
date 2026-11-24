import { z } from 'zod';

export const toneSchema = z.enum(['neutral', 'blue', 'green', 'amber', 'rose', 'violet']);
export const shapeSchema = z.enum(['rect', 'pill', 'ellipse', 'diamond', 'cylinder', 'note']);
export const directionSchema = z.enum(['RIGHT', 'DOWN']);

export const idSchema = z
	.string()
	.max(64)
	.regex(
		/^[a-z0-9][a-z0-9_-]*$/i,
		'Use letters, digits, "-" or "_", starting with a letter or digit'
	);

const labelSchema = z.string().min(1).max(120);
const edgeStyleSchema = z.enum(['solid', 'dashed']);
const arrowSchema = z.enum(['end', 'start', 'both', 'none']);

export const nodeSchema = z.object({
	id: idSchema,
	label: labelSchema,
	description: z.string().max(240).optional(),
	shape: shapeSchema.default('rect'),
	tone: toneSchema.default('neutral'),
	parent: idSchema.optional()
});

export const groupSchema = z.object({
	id: idSchema,
	label: labelSchema,
	tone: toneSchema.default('neutral'),
	parent: idSchema.optional()
});

export const edgeSchema = z.object({
	id: idSchema,
	from: idSchema,
	to: idSchema,
	label: z.string().max(60).optional(),
	style: edgeStyleSchema.default('solid'),
	arrow: arrowSchema.default('end')
});

export const sceneSchema = z.object({
	title: labelSchema,
	direction: directionSchema.default('RIGHT'),
	nodes: z.array(nodeSchema).default([]),
	groups: z.array(groupSchema).default([]),
	edges: z.array(edgeSchema).default([])
});

// Patches can't reuse the element schemas: their defaults would overwrite fields the caller didn't send.
const nodePatchSchema = z
	.object({
		label: labelSchema,
		description: z.string().max(240).nullable(),
		shape: shapeSchema,
		tone: toneSchema,
		parent: idSchema.nullable().describe('null moves the node out of its group')
	})
	.partial();

const groupPatchSchema = z
	.object({ label: labelSchema, tone: toneSchema, parent: idSchema.nullable() })
	.partial();

const edgePatchSchema = z
	.object({
		from: idSchema,
		to: idSchema,
		label: z.string().max(60).nullable(),
		style: edgeStyleSchema,
		arrow: arrowSchema
	})
	.partial();

export const opSchema = z.discriminatedUnion('op', [
	z.object({ op: z.literal('addNode'), node: nodeSchema }),
	z.object({ op: z.literal('updateNode'), id: idSchema, patch: nodePatchSchema }),
	z.object({ op: z.literal('removeNode'), id: idSchema }),
	z.object({ op: z.literal('addGroup'), group: groupSchema }),
	z.object({ op: z.literal('updateGroup'), id: idSchema, patch: groupPatchSchema }),
	z.object({ op: z.literal('removeGroup'), id: idSchema }),
	z.object({ op: z.literal('addEdge'), edge: edgeSchema }),
	z.object({ op: z.literal('updateEdge'), id: idSchema, patch: edgePatchSchema }),
	z.object({ op: z.literal('removeEdge'), id: idSchema }),
	z.object({ op: z.literal('setTitle'), title: z.string().min(1).max(120) }),
	z.object({ op: z.literal('setDirection'), direction: directionSchema })
]);

export type Tone = z.infer<typeof toneSchema>;
export type Shape = z.infer<typeof shapeSchema>;
export type DiagramNode = z.infer<typeof nodeSchema>;
export type DiagramGroup = z.infer<typeof groupSchema>;
export type DiagramEdge = z.infer<typeof edgeSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Op = z.infer<typeof opSchema>;

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

export type Layout = {
	width: number;
	height: number;
	nodes: Record<string, Box>;
	groups: Record<string, Box>;
	edges: Record<string, { points: Point[]; labelPos?: Point }>;
};

export type Revision = {
	n: number;
	at: string;
	message: string;
	scene: Scene;
	layout: Layout;
};

export type Diagram = {
	key: string;
	createdAt: string;
	revisions: Revision[];
};

export type DiagramSnapshot = {
	key: string;
	n: number;
	title: string;
	scene: Scene;
	layout: Layout;
};
