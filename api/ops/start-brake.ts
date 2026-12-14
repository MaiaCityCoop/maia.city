// I-459: the brake on cloud worker starts. Nothing is stopped for being many: a person stops them
// on the board, or live does when the last starts all came to nothing. What was decided waits. The
// newest record about the brake is its state, so there is nothing to keep in step with the trace.
import * as z from 'zod';
import { isAgent } from '../access';
import { CAPACITY } from '../capacity';
import type { Brake } from '../shared';
import { defineOp, OpError, type OpContext } from './registry';
import { appendTrace } from './trace';
import { transaction } from './tx';

const BRAKE = 'agents:brake';

/** Held by whoever takes a start, moves it to another task or turns the brake, after the intent's row. */
export const PLACES = "SELECT pg_advisory_xact_lock(hashtextextended('agent:cloud-worker', 0))";

/** The brake as the board shows it: its newest record. No row: never used. A live query. */
export const BRAKE_SQL = `SELECT t.id, t.at, t.title, t.actor, t.agent, (t.data->>'on')::boolean AS on
 FROM trace t WHERE t.subject = '${BRAKE}'
  AND NOT EXISTS (SELECT 1 FROM trace n WHERE n.subject = '${BRAKE}' AND n.seq > t.seq)`;

export const brakeNow = async (ctx: OpContext) => (await ctx.db.query<Brake>(BRAKE_SQL))[0] ?? null;

const pull = (ctx: OpContext, on: boolean, title: string, about: string[] = []) =>
	appendTrace(ctx, {
		about,
		kind: on ? 'blocked' : 'decided',
		title,
		outcome: on ? 'open' : 'ok',
		subject: BRAKE,
		data: { on }
	});

/**
 * Whether starts are stopped. Stops them itself when the last few since the brake was released all
 * went wrong: refused, or asked for some minutes ago and their intent never claimed. So it acts ten
 * minutes after the asks at the earliest: a whole hour's room, 90 with three tasks, may be out by
 * then. It ends a fault that goes on, it does not bound the first burst.
 */
export async function stopped(t: OpContext) {
	const brake = await brakeNow(t);
	if (brake?.on) return true;
	const { inARow, afterMinutes } = CAPACITY.agents.wrong;
	const last = await t.db.query<{ intent: string; wrong: boolean }>(
		`SELECT body->>'intent' AS intent, coalesce(error LIKE 'refused%', false) OR body->>'session' IS NULL AS wrong
		 FROM forge_outbox WHERE kind = 'start' AND parked_at IS NOT NULL
		 AND coalesce(error, '') NOT LIKE 'withdrawn%' AND parked_at > coalesce($1::timestamptz, '-infinity')
		 AND (body->>'session' IS NOT NULL OR error LIKE 'refused%' OR parked_at < now() - make_interval(mins => $2))
		 ORDER BY parked_at DESC, seq DESC LIMIT $3`,
		[brake?.at ?? null, afterMinutes, inARow]
	);
	if (last.length < inARow || !last.every((s) => s.wrong)) return false;
	await pull(
		t,
		true,
		`The last ${inARow} cloud workers never claimed their intent. Look at them. Start again?`,
		[...new Set(last.map((s) => s.intent))]
	);
	return true;
}

export const brakeOps = [
	defineOp({
		name: 'agent.brake',
		kind: 'mutation',
		description:
			"Stop every further start of a cloud worker at once (on: true), or let them start again (on: false). Running workers go on, and what was already decided waits and starts in order once released. Only a person releases it, on the board. Live also stops starts by itself when the last five came to nothing, but it can see that at the earliest ten minutes after they were asked for: by then a whole hour's room, 90 with three tasks, may have started.",
		input: z.object({ on: z.boolean(), why: z.string().trim().max(140).optional() }),
		run: async (ctx, i) => {
			if (!i.on && isAgent(ctx.user))
				throw new OpError(403, 'person_only: a person lets starts go on again, on the board');
			const title = i.on ? 'Cloud worker starts are stopped' : 'Cloud workers may start again';
			// Once this answers, no further start is asked for.
			return transaction(ctx, async (t) => {
				await t.db.query(PLACES);
				return pull(t, i.on, `${title}${i.why ? `: ${i.why}` : ''}`);
			});
		}
	}),
	defineOp({
		name: 'agent.live_brake',
		kind: 'query',
		description: 'A live subscription to the brake on cloud worker starts, for the board.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: BRAKE_SQL, params: [] })
	})
];
