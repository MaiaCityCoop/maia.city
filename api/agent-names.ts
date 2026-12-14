// I-443: whether a person confirmed an agent's name. A client picks its own name when it registers,
// so access by name (Claude's dreaming) needs the person's word for that one client. The word is a
// row of Better Auth's verification table, which only the server writes (as the hand-off does): live
// runs the trusted checkout's migrator, so a table or column of our own would not be there.

/**
 * An approval older than this was given before names were asked about: it keeps the name its client
 * had then. A client that changed since is on its own word again.
 */
export const NAMES_SINCE = new Date('2026-12-14T16:00:00Z');

/**
 * Where a confirmation is kept: by the id of the approval, so it ends with it and a new approval of
 * the same client starts unconfirmed. Its value is the name the person saw, so it covers no other.
 */
export const confirmationOf = (approval: string) => `agent-name:${approval}`;

export type Confirmation = { identifier: string; value: string };
type Approval = { id: string; createdAt: Date };
type Named = { name?: string | null; createdAt?: Date | null; updatedAt?: Date | null };

/** Whether the client's name is confirmed by this approval. `standing`: the ones not expired. */
export function isConfirmed(approval: Approval, client: Named, standing: Confirmation[]): boolean {
	const changed = client.updatedAt ?? client.createdAt;
	if (approval.createdAt < NAMES_SINCE && changed && changed < NAMES_SINCE) return true;
	const identifier = confirmationOf(approval.id);
	return standing.some((c) => c.identifier === identifier && c.value === client.name);
}

/** The same question in SQL, for an approval `a` and its client `c`. */
const SINCE = `'${NAMES_SINCE.toISOString()}'`;
export const CONFIRMED_SQL = `coalesce(
	a."createdAt" < ${SINCE} AND coalesce(c."updatedAt", c."createdAt") < ${SINCE}, false
) OR EXISTS (
	SELECT 1 FROM verification v
	WHERE v.identifier = '${confirmationOf('')}' || a.id AND v.value = c.name AND v."expiresAt" > now()
)`;
