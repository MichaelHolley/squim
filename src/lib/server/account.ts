import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';
import {
	deleteAllArtifacts,
	leaveSharedArtifacts,
	passOnSharedArtifacts
} from '#lib/server/artifact/access.js';

/**
 * Removes the user with their sessions, agent connections and the artifacts they own alone.
 * An artifact with editors passes to the editor added first.
 */
export function deleteAccount(userId: string) {
	db.transaction(() => {
		passOnSharedArtifacts(userId);
		// Deleting the user would cascade to their artifacts and editor rows too, but silently: open pages wouldn't notice.
		deleteAllArtifacts(userId);
		leaveSharedArtifacts(userId);

		db.delete(user).where(eq(user.id, userId)).run();
	});
}
