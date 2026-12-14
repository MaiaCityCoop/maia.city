// I-459: what the task service still takes this hour, read from the starts themselves. The numbers
// are the service's own (api/capacity.ts). Live adds one rule: an agent starts an intent once in a
// while, so a loop of withdrawing and delegating starts nothing.
import { isAgent } from '../access';
import { CAPACITY } from '../capacity';
import { readyPlaces } from '../cloud-tasks';
import { OpError, type OpContext } from './registry';

/** Asked for and not refused. parked_at is when it was asked. */
const ASKED =
	"kind IN ('start', 'review') AND parked_at IS NOT NULL AND coalesce(error, '') NOT LIKE 'refused%'";

/** Each task with room left, the emptiest first. */
export async function roomNow(ctx: OpContext) {
	const used = await ctx.db.query<{ place: string; n: number }>(
		`SELECT task AS place, count(*)::int AS n FROM forge_outbox
		 WHERE ${ASKED} AND task IS NOT NULL AND parked_at > now() - interval '1 hour' GROUP BY task`
	);
	const taken = new Map(used.map((u) => [u.place, u.n]));
	return readyPlaces()
		.map(({ place, perHour }) => ({ place, left: perHour - (taken.get(place) ?? 0) }))
		.filter((p) => p.left > 0)
		.sort((a, b) => b.left - a.left);
}

/** Refuses an agent's second start of an intent for one purpose. The caller holds the intent's row. */
export async function refuseTooSoon(
	t: OpContext,
	intent: string,
	purpose: keyof typeof CAPACITY.agents.againAfterMinutes
) {
	// On the board a person sees what they start again.
	if (!isAgent(t.user)) return;
	const minutes = CAPACITY.agents.againAfterMinutes[purpose];
	const [again] = await t.db.query(
		`SELECT 1 FROM forge_outbox WHERE ${ASKED} AND body->>'intent' = $1
		 AND body->>'purpose' = $2 AND parked_at > now() - make_interval(mins => $3) LIMIT 1`,
		[intent, purpose, minutes]
	);
	if (again)
		throw new OpError(
			400,
			`too_soon: a cloud worker was started for this intent less than ${minutes} minutes ago. Only a person on the board can start another before that`
		);
}
