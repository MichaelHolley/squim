import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';
import type { Layout, Scene } from '#lib/diagram/schema.js';
import { user } from './auth.schema.js';

export const diagram = sqliteTable(
	'diagram',
	{
		id: text('id').primaryKey(),
		ownerId: text('owner_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		public: integer('public', { mode: 'boolean' }).notNull().default(false),
		createdAt: text('created_at').notNull()
	},
	(table) => [uniqueIndex('diagram_owner_key_idx').on(table.ownerId, table.key)]
);

export const diagramEditor = sqliteTable(
	'diagram_editor',
	{
		diagramId: text('diagram_id')
			.notNull()
			.references(() => diagram.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		addedAt: text('added_at').notNull()
	},
	(table) => [
		primaryKey({ columns: [table.diagramId, table.userId] }),
		index('diagram_editor_user_idx').on(table.userId)
	]
);

export const revision = sqliteTable(
	'revision',
	{
		diagramId: text('diagram_id')
			.notNull()
			.references(() => diagram.id, { onDelete: 'cascade' }),
		n: integer('n').notNull(),
		at: text('at').notNull(),
		message: text('message').notNull(),
		scene: text('scene', { mode: 'json' }).$type<Scene>().notNull(),
		layout: text('layout', { mode: 'json' }).$type<Layout>().notNull()
	},
	(table) => [primaryKey({ columns: [table.diagramId, table.n] })]
);

export * from './auth.schema.js';
