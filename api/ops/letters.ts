// I-459: a message for one session. It waits in the inbox as every message does, and an outbox row
// names the session, so it is answered with that session's next call and with nobody else's.
import { agentName } from '../principal';
import type { OpContext } from './registry';

/** SQL: the inbox row m is addressed to another session than $n. */
export const FOR_ANOTHER = (session: string) => `EXISTS (SELECT 1 FROM forge_outbox l
 WHERE l.key = 'letter:' || m.id AND l.kind = 'letter' AND l.body->>'session' <> ${session})`;

/** SQL: the inbox row m is addressed to the session $n. */
export const FOR_SESSION = (session: string) => `EXISTS (SELECT 1 FROM forge_outbox l
 WHERE l.key = 'letter:' || m.id AND l.kind = 'letter' AND l.body->>'session' = ${session})`;

/** Leaves a message about an intent for one session. Call it inside the change it tells about. */
export async function post(
	ctx: OpContext,
	intent: string,
	session: string,
	body: string,
	/** I-462: the READY whose findings it brings. */
	of?: string
) {
	const id = crypto.randomUUID();
	const sender = ctx.user.agent ? (agentName(ctx.user) ?? ctx.user.name) : ctx.user.name;
	await ctx.db.query('INSERT INTO inbox (id, intent_id, body, sender) VALUES ($1, $2, $3, $4)', [
		id,
		intent,
		body.slice(0, 4000),
		sender
	]);
	await ctx.db.query(
		`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at)
		 VALUES ($1, 'letter', 'agents', $2::jsonb, now())`,
		[`letter:${id}`, JSON.stringify({ kind: 'letter', message: id, session, of })]
	);
	return id;
}
