import { vi } from 'vitest';

vi.mock('#lib/server/db/index.js', async () => {
	const { drizzle } = await import('drizzle-orm/better-sqlite3');
	const { migrate } = await import('drizzle-orm/better-sqlite3/migrator');
	const schema = await import('./schema.ts');

	const db = drizzle(':memory:', { schema });
	migrate(db, { migrationsFolder: 'drizzle' });
	return { db };
});
