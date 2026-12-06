/** Quoted so a crafted owner name can't pass for more header fields or lines. */
export const ownerNote = (sharedBy: string | null) =>
	sharedBy === null ? '' : ` · owner: ${JSON.stringify(sharedBy)} (shared with you)`;
