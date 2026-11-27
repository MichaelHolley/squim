import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Layout, Scene } from '#lib/diagram/schema.js';

export const diagram = sqliteTable('diagram', {
	key: text('key').primaryKey(),
	createdAt: text('created_at').notNull()
});

export const revision = sqliteTable(
	'revision',
	{
		diagramKey: text('diagram_key')
			.notNull()
			.references(() => diagram.key, { onDelete: 'cascade' }),
		n: integer('n').notNull(),
		at: text('at').notNull(),
		message: text('message').notNull(),
		scene: text('scene', { mode: 'json' }).$type<Scene>().notNull(),
		layout: text('layout', { mode: 'json' }).$type<Layout>().notNull()
	},
	(table) => [primaryKey({ columns: [table.diagramKey, table.n] })]
);

export * from './auth.schema.js';
