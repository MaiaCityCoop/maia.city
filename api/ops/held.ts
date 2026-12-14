// I-280: a session's claim lives as long as the session works, and it hears the board, with no
// client of its own doing anything. Every execute passes here: the MCP session holding a claim on
// an intent in work has its lease renewed (a lapsed one too, while nobody took it over: the token
// proves nothing happened), and the answer carries that intent's unread messages, each once. This
// is what the maia mod's heartbeat and inbox hook did for a local session only.
import type { Runtime } from '../adapters';
import { may } from '../access';
import type { User } from '../identity';
import { log } from '../log';
import { HOLDABLE } from '../intent-lifecycle';
import { FOR_ANOTHER, FOR_SESSION } from './letters';
import { LEASE_S } from './intent-edit';

export type BoardMessage = { body: string; sender: string; at: string };
export type Board = { intent: string; messages: BoardMessage[] }[];

/** Renews the session's claims and answers their unread messages; null when there are none. */
export async function keepHeld(user: User, runtime: Runtime): Promise<Board | null> {
	// Only an MCP session (an agent's, Mcp-Session-Id) is a holder here; a person's claim is kept
	// by their own edits.
	if (!user.session) return null;
	try {
		// Lock in delivery.end_claims order. The claim rows remain locked until the
		// matching messages are marked read, even during a simultaneous takeover.
		const read = await runtime.db.query<BoardMessage & { name: string }>(
			`
 WITH locked AS MATERIALIZED (
 SELECT c.intent_id,i.seq FROM claim c JOIN intent i ON i.id=c.intent_id
 WHERE c.holder=$1 AND i.state=ANY($3::text[])
 ORDER BY c.intent_id FOR UPDATE OF c
 ), held AS (
 UPDATE claim c SET expires_at=greatest(c.expires_at,now()+make_interval(secs=>$2))
 FROM locked l WHERE c.intent_id=l.intent_id AND c.holder=$1
 RETURNING c.intent_id,'I-' || l.seq AS name
 ), messages AS (
 UPDATE inbox m SET read_at=now() FROM held h
 WHERE m.intent_id=h.intent_id AND m.read_at IS NULL AND NOT ${FOR_ANOTHER('$1')} AND NOT ${FOR_SESSION('$1')}
 RETURNING h.name,m.body,m.sender,m.at,m.seq
 ), letters AS (
 UPDATE inbox m SET read_at=now() FROM intent i
 WHERE i.id=m.intent_id AND m.read_at IS NULL AND $4 AND ${FOR_SESSION('$1')}
 RETURNING 'I-' || i.seq AS name,m.body,m.sender,m.at,m.seq
 ) SELECT name,body,sender,at FROM (SELECT name,body,sender,at,seq FROM messages UNION ALL SELECT name,body,sender,at,seq FROM letters) m ORDER BY seq`,
			// An assignment names an intent, so only someone who may read intents gets it.
			[user.session, LEASE_S, HOLDABLE, may(user, 'intent.get')]
		);
		if (!read.length) return null;
		const byIntent = new Map<string, BoardMessage[]>();
		for (const { name, ...message } of read) {
			const messages = byIntent.get(name) ?? [];
			messages.push(message);
			byIntent.set(name, messages);
		}
		return Array.from(byIntent, ([intent, messages]) => ({ intent, messages }));
	} catch (e) {
		// The calls already ran; a failed renewal leaves the messages unread for the next one.
		log('error', 'held.keep_failed', { error: e });
		return null;
	}
}
