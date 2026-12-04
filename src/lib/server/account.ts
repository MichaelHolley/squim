import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';
import {
	deleteAllDiagrams,
	leaveSharedDiagrams,
	passOnSharedDiagrams
} from '#lib/server/diagram/store.js';

/**
 * Removes the user with their sessions, agent connections and the diagrams they own alone.
 * A diagram with editors passes to the editor added first.
 */
export function deleteAccount(userId: string) {
	db.transaction(() => {
		passOnSharedDiagrams(userId);
		// Deleting the user would cascade to their diagrams and editor rows too, but silently: open pages wouldn't notice.
		deleteAllDiagrams(userId);
		leaveSharedDiagrams(userId);

		db.delete(user).where(eq(user.id, userId)).run();
	});
}
