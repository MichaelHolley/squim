import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';
import { deleteAllDiagrams } from '#lib/server/diagram/store.js';

/** Removes the user with their diagrams, sessions and agent connections. */
export function deleteAccount(userId: string) {
	// Deleting the user would cascade to the diagrams too, but silently: open pages wouldn't notice.
	deleteAllDiagrams(userId);

	db.delete(user).where(eq(user.id, userId)).run();
}
