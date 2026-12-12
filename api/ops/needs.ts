// I-260: what an intent needs before its work may start, as links between intents (intent_need) with
// a level: 'merged' (the code is on main, to build on) or 'live' (the behaviour runs on live). This is
// the one answer to "what does it still wait for"; delegation, the landing hook, the sweep, the work
// queue and the board all read it. It imports no other op module, so any of them may import it.
import { HOLDABLE, NEED_LEVELS, NEED_UNMET, type NeedLevel } from '../intent-lifecycle';
import type { OpContext } from './registry';

// I-294: the levels and what meets them are the lifecycle's; its old importers keep reading them here.
export { NEED_LEVELS, type NeedLevel };

/** One need not met yet: the intent named, the level it must reach, where it is now. */
export type Wait = { id: string; name: string; level: NeedLevel; state: string };

/** The SQL condition, over intent_need n and the needed intent x, that a need is not met yet. */
// A submitted revision is authoritative even when the intent's stored state lags.
export const UNMET = `coalesce((select case n.level when 'live' then dep.phase <> 'live'
 else dep.state <> 'verified' end from delivery.board dep where dep.intent=x.id),
 ${NEED_UNMET('x.state', 'n.level')})`;

/**
 * What each of the given intents still waits for, in one read: its needs whose intent has not
 * reached the need's level ('merged' is met by merged, proposal, shipping or live; 'live' only by
 * live). An archived need never lands: it stays in the answer with state 'archived', for a person.
 */
export async function waitsOf(ctx: OpContext, ids: string[]) {
	const out = new Map<string, Wait[]>(ids.map((id) => [id, []]));
	if (!ids.length) return out;
	const rows = await ctx.db.query<Wait & { intent_id: string }>(
		`SELECT n.intent_id, x.id, 'I-' || x.seq AS name, n.level, x.state
		 FROM intent_need n JOIN intent x ON x.id = n.need_id
		 WHERE n.intent_id = ANY($1::uuid[]) AND ${UNMET}
		 ORDER BY n.intent_id, x.seq`,
		[ids]
	);
	for (const { intent_id, ...w } of rows) out.get(intent_id)?.push(w);
	return out;
}

import { waitText } from '../shared';
export { waitText };

export async function boardWaits(ctx: OpContext) {
	const ids = await ctx.db.query<{ id: string }>(
		`SELECT DISTINCT n.intent_id AS id FROM intent_need n JOIN intent i ON i.id = n.intent_id
				 WHERE i.state = ANY($1::text[]) ORDER BY n.intent_id LIMIT 500`,
		[HOLDABLE]
	);
	const waits = await waitsOf(
		ctx,
		ids.map((r) => r.id)
	);
	return Object.fromEntries(
		[...waits].filter(([, w]) => w.length).map(([id, w]) => [id, waitText(w)])
	);
}
