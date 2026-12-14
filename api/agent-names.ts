// I-443: whether a person confirmed an agent's name. A client picks its own name when it registers,
// so access by name (Claude's dreaming) needs the person's word for that one client. The word is a
// row of Better Auth's verification table, which only the server writes (as the hand-off does): live
// runs the trusted checkout's migrator, so a table or column of our own would not be there.

/** Approvals older than this were given before names were asked about: they keep their name. */
export const NAMES_SINCE = new Date('2026-12-14T16:00:00Z');

/**
 * Where a confirmation is kept: by the id of the approval, so it ends with it and a new approval of
 * the same client starts unconfirmed. Its value is the name, so it never covers another one.
 */
export const confirmationOf = (approval: string) => `agent-name:${approval}`;

/** The same question in SQL, for an approval `a` and its client `c`. */
export const CONFIRMED_SQL = `(a."createdAt" < '${NAMES_SINCE.toISOString()}' OR EXISTS (
	SELECT 1 FROM verification v
	WHERE v.identifier = '${confirmationOf('')}' || a.id AND v.value = c.name AND v."expiresAt" > now()
))`;
