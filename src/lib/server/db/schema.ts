import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';
import { artifactKinds } from '#lib/artifact/schema.js';
import type { Layout, Scene } from '#lib/diagram/schema.js';
import { user } from './auth.schema.js';

export const artifact = sqliteTable(
	'artifact',
	{
		id: text('id').primaryKey(),
		ownerId: text('owner_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		// The default only lets SQLite add the column to existing rows; every insert sets the kind.
		kind: text('kind', { enum: artifactKinds }).notNull().default('diagram'),
		key: text('key').notNull(),
		public: integer('public', { mode: 'boolean' }).notNull().default(false),
		createdAt: text('created_at').notNull()
	},
	(table) => [uniqueIndex('artifact_owner_kind_key_idx').on(table.ownerId, table.kind, table.key)]
);

export const artifactEditor = sqliteTable(
	'artifact_editor',
	{
		artifactId: text('artifact_id')
			.notNull()
			.references(() => artifact.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		addedAt: text('added_at').notNull()
	},
	(table) => [
		primaryKey({ columns: [table.artifactId, table.userId] }),
		index('artifact_editor_user_idx').on(table.userId)
	]
);

export const diagramRevision = sqliteTable(
	'diagram_revision',
	{
		artifactId: text('artifact_id')
			.notNull()
			.references(() => artifact.id, { onDelete: 'cascade' }),
		n: integer('n').notNull(),
		at: text('at').notNull(),
		message: text('message').notNull(),
		scene: text('scene', { mode: 'json' }).$type<Scene>().notNull(),
		layout: text('layout', { mode: 'json' }).$type<Layout>().notNull()
	},
	(table) => [primaryKey({ columns: [table.artifactId, table.n] })]
);

export const markdownRevision = sqliteTable(
	'markdown_revision',
	{
		artifactId: text('artifact_id')
			.notNull()
			.references(() => artifact.id, { onDelete: 'cascade' }),
		n: integer('n').notNull(),
		at: text('at').notNull(),
		message: text('message').notNull(),
		body: text('body').notNull()
	},
	(table) => [primaryKey({ columns: [table.artifactId, table.n] })]
);

export * from './auth.schema.js';
