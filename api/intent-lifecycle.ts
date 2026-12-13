// I-294: the intent lifecycle, declared once (G-351). The states in their order, the sets that
// belong together, the need levels and what meets them, the SQL fragments that read those sets,
// and the one compare-and-set move. Every reader (api/ops, src/lib/stages, the dashboard) takes
// them from here; nothing else spells out a state list, a state predicate or a state write.
// Pure: no database and no runtime dependencies, so the UI and gates import it too.

export const STATES = [
	'idea',
	'defined',
	'working',
	'merged',
	'proposal',
	'shipping',
	'live',
	'archived'
] as const;
export type IntentState = (typeof STATES)[number];

const of = <const T extends readonly IntentState[]>(...s: T) => s;

/** States a session may hold (I-8, I-187): an idea it starts on, and the work before it lands. */
export const HOLDABLE: readonly string[] = of('idea', 'defined', 'working');
/** Landed on main and beyond, in the order they run (I-144). */
export const DELIVERED = of('merged', 'proposal', 'shipping', 'live');
/** Landed but not yet live: what a merged-level need accepts besides live. */
export const LANDING = of('merged', 'proposal', 'shipping');
/** On the board's way: every state but live and archived. */
export const IN_FLIGHT = STATES.filter((s) => s !== 'live' && s !== 'archived');
/** Not archived. */
export const OPEN = STATES.filter((s) => s !== 'archived');
/** Defined and not yet landed: the work whose Touches may overlap (I-62). */
export const BUILDING = of('defined', 'working');
/** Nothing built on it yet: its todos may still be removed rather than dropped (I-144). */
export const UNBUILT = of('idea', 'defined', 'archived');

/** I-260: what an intent may wait for of another: that it merged, or that it is live. */
export const NEED_LEVELS = ['merged', 'live'] as const;
export type NeedLevel = (typeof NEED_LEVELS)[number];

/** Whether an intent in state meets a need of this level. */
export const meets = (level: string, state: string) =>
	state === 'live' || (level === 'merged' && (LANDING as readonly string[]).includes(state));

/** Whether a state is one of the delivered ones. */
export const isDelivered = (s: string) => (DELIVERED as readonly string[]).includes(s);

/** I-144: a move into a delivered state from before it; moves back (a revert) stay free. */
export const forward = (from: string, to: string) => {
	const at = (DELIVERED as readonly string[]).indexOf(to);
	return at >= 0 && !DELIVERED.slice(at).some((s) => s === from);
};

// --- SQL --------------------------------------------------------------------
// Constant fragments built from the sets above (G-178: values still go in as $n).

const list = (set: readonly string[]) => set.map((s) => `'${s}'`).join(', ');

/** `col IN (...)` for one of the sets. */
export const STATE_IN = (col: string, set: readonly string[]) => `${col} IN (${list(set)})`;
/** `col NOT IN (...)` for one of the sets. */
export const STATE_NOT_IN = (col: string, set: readonly string[]) => `${col} NOT IN (${list(set)})`;
/** `col = '<state>'` for one declared state. */
export const STATE_IS = (col: string, s: IntentState) => `${col} = '${s}'`;
/** Not archived. */
export const IS_OPEN = (col: string) => `${col} <> 'archived'`;
/** Landed on main or beyond. */
export const IS_DELIVERED = (col: string) => STATE_IN(col, DELIVERED);
/** Held-able: idea, defined, working. */
export const IS_HOLDABLE = (col: string) => STATE_IN(col, HOLDABLE);
/** A need of level (column) on an intent in state (column) is not met yet; meets() in SQL. */
export const NEED_UNMET = (state: string, level: string) =>
	`NOT (${state} = 'live' OR (${level} = 'merged' AND ${STATE_IN(state, LANDING)}))`;

/**
 * The one move (I-294): from the state its caller read to the next, compare-and-set. $1 id, $2 the
 * state read, $3 the new state, $4 a new position (null keeps it). No row back: the intent had
 * already left the state read, and nothing moved.
 */
export const MOVE_SQL = `UPDATE intent SET state = $3, position = coalesce($4, position), updated_at = now(),
	state_since = CASE WHEN state = $3 THEN state_since ELSE now() END
	WHERE id = $1 AND state = $2 RETURNING id, pg_current_xact_id()::text AS txid`;
