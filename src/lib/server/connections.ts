import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '#lib/server/db/index.js';
import { oauthClient, oauthConsent, oauthRefreshToken } from '#lib/server/db/schema.js';

export type Connection = {
	clientId: string;
	name: string;
	scopes: string[];
	connectedAt: Date;
};

/** better-auth stringifies arrays for SQLite before the JSON column does, so a stored list reads back as a JSON string. */
const storedScopesSchema = z
	.string()
	.transform((value) => JSON.parse(value))
	.pipe(z.array(z.string()));

/** Access tokens are self-contained JWTs, so requiring a live consent is what makes revoking take effect immediately. */
export function hasConsent(userId: string, clientId: string): boolean {
	return Boolean(
		db
			.select({ id: oauthConsent.id })
			.from(oauthConsent)
			.where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)))
			.get()
	);
}

export function listConnections(userId: string): Connection[] {
	return db
		.select({
			clientId: oauthConsent.clientId,
			name: oauthClient.name,
			scopes: oauthConsent.scopes,
			connectedAt: oauthConsent.createdAt
		})
		.from(oauthConsent)
		.innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
		.where(eq(oauthConsent.userId, userId))
		.orderBy(desc(oauthConsent.createdAt))
		.all()
		.map((row) => ({
			...row,
			name: row.name ?? row.clientId,
			scopes: storedScopesSchema.parse(row.scopes)
		}));
}

export function revokeConnection(userId: string, clientId: string) {
	db.transaction((tx) => {
		const owned = (table: typeof oauthConsent | typeof oauthRefreshToken) =>
			and(eq(table.userId, userId), eq(table.clientId, clientId));

		tx.delete(oauthConsent).where(owned(oauthConsent)).run();
		tx.delete(oauthRefreshToken).where(owned(oauthRefreshToken)).run();
	});
}
