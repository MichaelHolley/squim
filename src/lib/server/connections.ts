import { and, desc, eq, gt, isNotNull, isNull, max, min, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { oauthClient, oauthConsent, oauthRefreshToken } from '#lib/server/db/schema.js';

/** One login of an agent: a refresh-token family that keeps its `authorizationCodeId` through every rotation. */
export type Machine = {
	id: string;
	connectedAt: Date;
	lastActiveAt: Date;
};

export type Connection = {
	clientId: string;
	name: string;
	scopes: string[];
	connectedAt: Date;
	machines: Machine[];
};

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

function liveRefreshToken(now: Date) {
	return and(isNull(oauthRefreshToken.revoked), gt(oauthRefreshToken.expiresAt, now));
}

function listMachines(userId: string) {
	const now = new Date();

	return db
		.select({
			clientId: oauthRefreshToken.clientId,
			id: oauthRefreshToken.authorizationCodeId,
			connectedAt: min(oauthRefreshToken.createdAt),
			lastActiveAt: max(oauthRefreshToken.createdAt)
		})
		.from(oauthRefreshToken)
		.where(
			and(eq(oauthRefreshToken.userId, userId), isNotNull(oauthRefreshToken.authorizationCodeId))
		)
		.groupBy(oauthRefreshToken.clientId, oauthRefreshToken.authorizationCodeId)
		.having(sql`sum(case when ${liveRefreshToken(now)} then 1 else 0 end) > 0`)
		.orderBy(desc(max(oauthRefreshToken.createdAt)))
		.all()
		.map((row) => ({
			clientId: row.clientId,
			id: row.id!,
			connectedAt: new Date(row.connectedAt!),
			lastActiveAt: new Date(row.lastActiveAt!)
		}));
}

export function listConnections(userId: string): Connection[] {
	const machines = listMachines(userId);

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
			scopes: Array.isArray(row.scopes) ? (row.scopes as string[]) : [],
			machines: machines
				.filter((machine) => machine.clientId === row.clientId)
				.map(({ id, connectedAt, lastActiveAt }) => ({ id, connectedAt, lastActiveAt }))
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

/** The machine's current access token keeps working until it expires; dropping the consent with the last machine cuts that one off at once. */
export function revokeMachine(userId: string, clientId: string, machineId: string) {
	db.transaction((tx) => {
		const ownedByClient = (table: typeof oauthConsent | typeof oauthRefreshToken) =>
			and(eq(table.userId, userId), eq(table.clientId, clientId));

		tx.delete(oauthRefreshToken)
			.where(
				and(ownedByClient(oauthRefreshToken), eq(oauthRefreshToken.authorizationCodeId, machineId))
			)
			.run();

		const remaining = tx
			.select({ id: oauthRefreshToken.id })
			.from(oauthRefreshToken)
			.where(and(ownedByClient(oauthRefreshToken), liveRefreshToken(new Date())))
			.get();

		if (!remaining) {
			tx.delete(oauthConsent).where(ownedByClient(oauthConsent)).run();
		}
	});
}
