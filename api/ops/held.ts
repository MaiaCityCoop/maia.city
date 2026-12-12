// I-280: a session's claim lives as long as the session works, and it hears the board, with no
// client of its own doing anything. Every execute passes here: the MCP session holding a claim on
// an intent in work has its lease renewed (a lapsed one too, while nobody took it over: the token
// proves nothing happened), and the answer carries that intent's unread messages, each once. This
// is what the maia mod's heartbeat and inbox hook did for a local session only.
import { getAdapters } from '../adapters';
import type { User } from '../identity';
import { log } from '../log';
import { HOLDABLE, LEASE_S } from './intents';

export type BoardMessage = { body: string; sender: string; at: string };
export type Board = { intent: string; messages: BoardMessage[] }[];

/** Renews the session's claims and answers their unread messages; null when there are none. */
export async function keepHeld(user: User, runtime = getAdapters()): Promise<Board | null> {
	// Only an MCP session (an agent's, Mcp-Session-Id) is a holder here; a person's claim is kept
	// by their own edits.
	if (!user.session) return null;
	try {
		const { db } = runtime;
		const held = await db.query<{ id: string; name: string }>(
			`UPDATE claim c SET expires_at = greatest(c.expires_at, now() + make_interval(secs => $2))
			 FROM intent i
			 WHERE i.id = c.intent_id AND c.holder = $1 AND i.state = ANY($3::text[])
			 RETURNING c.intent_id AS id, 'I-' || i.seq AS name`,
			[user.session, LEASE_S, HOLDABLE]
		);
		if (!held.length) return null;
		const read = await db.query<BoardMessage & { intent_id: string; seq: string }>(
			`UPDATE inbox SET read_at = now() WHERE id IN (
			   SELECT id FROM inbox WHERE intent_id = ANY($1::uuid[]) AND read_at IS NULL ORDER BY seq FOR UPDATE)
			 RETURNING intent_id, body, sender, at, seq`,
			[held.map((h) => h.id)]
		);
		if (!read.length) return null;
		read.sort((a, b) => Number(a.seq) - Number(b.seq));
		return held
			.map((h) => ({
				intent: h.name,
				messages: read
					.filter((m) => m.intent_id === h.id)
					.map(({ body, sender, at }) => ({ body, sender, at }))
			}))
			.filter((b) => b.messages.length);
	} catch (e) {
		// The calls already ran; a failed renewal leaves the messages unread for the next one.
		log('error', 'held.keep_failed', { error: e });
		return null;
	}
}
