import { z } from 'zod';
import { iconKeys } from './icon-keys.ts';

export const toneSchema = z
	.enum(['neutral', 'blue', 'green', 'amber', 'rose', 'violet'])
	.describe(
		'Colour carrying meaning, e.g. one per domain or layer. Keep most elements neutral; use at most 3-4 tones per diagram'
	);
export const shapeSchema = z
	.enum(['rect', 'pill', 'ellipse', 'diamond', 'cylinder', 'note'])
	.describe(
		'rect: component or service · pill: start/end or external actor · ellipse: state or concept · diamond: decision · cylinder: database, queue or storage · note: annotation'
	);
export const iconSchema = z
	.enum(iconKeys)
	.describe(
		'Symbol drawn above the label: a concept (server, database, queue, user, lock…) or a technology (kubernetes, postgresql, redis, stripe…)'
	);
export const directionSchema = z
	.enum(['RIGHT', 'DOWN'])
	.describe(
		'Flow of the automatic layout. RIGHT for pipelines and architecture, DOWN for hierarchies and flowcharts'
	);

export const idSchema = z
	.string()
	.max(64)
	.regex(
		/^[a-z0-9][a-z0-9_-]*$/i,
		'Use letters, digits, "-" or "_", starting with a letter or digit'
	);

export const diagramIdLength = 12;

export const diagramIdSchema = z
	.string()
	.regex(
		new RegExp(`^[a-z0-9]{${diagramIdLength}}$`),
		`A diagram id is ${diagramIdLength} lowercase letters or digits. Use diagram_find to look it up`
	);

const labelSchema = z.string().min(1).max(120).describe('Short name, 1-4 words');
const descriptionSchema = z.string().max(240).describe('Detail shown under the label');
const edgeLabelSchema = z.string().max(60).describe('A verb or protocol, 1-3 words');
const endpointLabelSchema = z.string().min(1).max(30);
const startLabelDescription =
	'Text beside the line where it leaves "from", e.g. a cardinality ("1", "0..*") or role';
const endLabelDescription =
	'Text beside the line where it reaches "to", e.g. a cardinality ("1", "0..*") or role';
const titleSchema = z.string().min(1).max(120).describe('Diagram title');
const nodeParentSchema = idSchema.describe('Id of the group the node sits in');
const groupParentSchema = idSchema.describe('Id of the enclosing group, for nesting');
const fromSchema = idSchema.describe('Source node id. Edges connect nodes, not groups');
const toSchema = idSchema.describe('Target node id. Edges connect nodes, not groups');
const edgeStyleSchema = z
	.enum(['solid', 'dashed'])
	.describe('dashed for optional, async or planned connections');
const arrowSchema = z.enum(['end', 'both', 'none']).describe('Which ends get an arrowhead');
const reverseLayoutSchema = z
	.boolean()
	.describe(
		'Lay the edge out as if it ran from "to" to "from", placing "to" earlier in the flow. Meaning and arrow stay unchanged'
	);

export const nodeSchema = z.object({
	id: idSchema.describe('Unique node id, referenced by edges'),
	label: labelSchema,
	description: descriptionSchema.optional(),
	shape: shapeSchema.default('rect'),
	tone: toneSchema.default('neutral'),
	icon: iconSchema.optional(),
	parent: nodeParentSchema.optional()
});

export const groupSchema = z.object({
	id: idSchema.describe('Unique group id, referenced by parent fields'),
	label: labelSchema,
	tone: toneSchema.default('neutral'),
	parent: groupParentSchema.optional()
});

export const edgeSchema = z.object({
	id: idSchema.describe('Unique edge id'),
	from: fromSchema,
	to: toSchema,
	label: edgeLabelSchema.optional(),
	startLabel: endpointLabelSchema.describe(startLabelDescription).optional(),
	endLabel: endpointLabelSchema.describe(endLabelDescription).optional(),
	style: edgeStyleSchema.default('solid'),
	arrow: arrowSchema.default('end'),
	reverseLayout: reverseLayoutSchema.optional()
});

export const sceneSchema = z.object({
	title: titleSchema,
	direction: directionSchema.default('RIGHT'),
	nodes: z
		.array(nodeSchema)
		.default([])
		.describe('When edges form a cycle, nodes declared earlier come first in the flow'),
	groups: z.array(groupSchema).default([]).describe('Boxes around related nodes; groups can nest'),
	edges: z.array(edgeSchema).default([])
});

// Patches can't reuse the element schemas: their defaults would overwrite fields the caller didn't send.
const nodePatchSchema = z
	.object({
		label: labelSchema,
		description: descriptionSchema
			.nullable()
			.describe('Detail shown under the label; null removes it'),
		shape: shapeSchema,
		tone: toneSchema,
		icon: iconSchema.nullable().describe('Symbol drawn above the label; null removes it'),
		parent: nodeParentSchema
			.nullable()
			.describe('Id of the group the node sits in; null moves it out of its group')
	})
	.partial();

const groupPatchSchema = z
	.object({
		label: labelSchema,
		tone: toneSchema,
		parent: groupParentSchema
			.nullable()
			.describe('Id of the enclosing group; null moves it to the top level')
	})
	.partial();

const edgePatchSchema = z
	.object({
		from: fromSchema,
		to: toSchema,
		label: edgeLabelSchema.nullable().describe('A verb or protocol, 1-3 words; null removes it'),
		startLabel: endpointLabelSchema
			.nullable()
			.describe(`${startLabelDescription}; null removes it`),
		endLabel: endpointLabelSchema.nullable().describe(`${endLabelDescription}; null removes it`),
		style: edgeStyleSchema,
		arrow: arrowSchema,
		reverseLayout: reverseLayoutSchema
	})
	.partial();

export const opSchema = z.discriminatedUnion('op', [
	z.object({ op: z.literal('addNode'), node: nodeSchema }),
	z.object({ op: z.literal('updateNode'), id: idSchema, patch: nodePatchSchema }),
	z
		.object({ op: z.literal('removeNode'), id: idSchema })
		.describe('Also removes the edges connected to the node'),
	z.object({ op: z.literal('addGroup'), group: groupSchema }),
	z.object({ op: z.literal('updateGroup'), id: idSchema, patch: groupPatchSchema }),
	z
		.object({ op: z.literal('removeGroup'), id: idSchema })
		.describe("Moves the group's children to its parent group"),
	z.object({ op: z.literal('addEdge'), edge: edgeSchema }),
	z.object({ op: z.literal('updateEdge'), id: idSchema, patch: edgePatchSchema }),
	z.object({ op: z.literal('removeEdge'), id: idSchema }),
	z.object({ op: z.literal('setTitle'), title: titleSchema }),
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
	edges: Record<
		string,
		{ points: Point[]; labelPos?: Point; startLabelPos?: Point; endLabelPos?: Point }
	>;
};

export type Revision = {
	n: number;
	at: string;
	message: string;
	scene: Scene;
	layout: Layout;
};

export type IconGlyph = { size: number; paths: { d: string; evenOdd?: boolean }[] };

export type DiagramSnapshot = {
	id: string;
	key: string;
	n: number;
	title: string;
	scene: Scene;
	layout: Layout;
	icons: Record<string, IconGlyph>;
};

/** A snapshot with its message and time. A message describes the edit from the revision before, so it is history. */
export type DiagramRevision = DiagramSnapshot & Pick<Revision, 'at' | 'message'>;

/** A diagram in its viewer's overview. `sharedBy` names the owner when the viewer is an editor. */
export type DiagramSummary = DiagramRevision & { sharedBy: string | null };

export type Person = { id: string; name: string; email: string };

export type DiagramView = { public: boolean } & (
	| (DiagramRevision & { canEdit: true; canDelete: boolean; owner: Person; editors: Person[] })
	| (DiagramSnapshot & { canEdit: false })
);

export type EditableDiagram = Extract<DiagramView, { canEdit: true }>;
