import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';

export function createTestUser(name: string): string {
	const id = randomUUID();
	db.insert(user)
		.values({ id, name, email: `${name}-${id}@squim.test` })
		.run();
	return id;
}

export const emailOf = (id: string): string =>
	db.select({ email: user.email }).from(user).where(eq(user.id, id)).get()!.email;
