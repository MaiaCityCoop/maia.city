// I-459: everything a card shows beside its intent, in one live feed. A feed is a connection for as
// long as the board is open, and a browser gives one host only six, so a new fact is a new row here
// and never a feed of its own: its kind, the intent it belongs to (none for the whole board), and
// its data as the board reads it.
import * as z from 'zod';
import { PRS_SQL } from './github-events';
import { CLAIMS_SQL } from './intents';
import { QUESTIONS_SQL } from './questions';
import { defineOp } from './registry';
import { REVIEWS_SQL } from './reviews';
import { BRAKE_SQL } from './start-brake';
import { TASKS_SQL } from './tasks';

/** A fact's kind, the query of its data, and where in that data its intent is. */
const FACTS: [kind: string, sql: string, intent: string][] = [
	['claim', CLAIMS_SQL, 'x.intent_id::text'],
	['pr', PRS_SQL, 'x.intent_id::text'],
	['task', TASKS_SQL, 'x.intent_id::text'],
	['question', QUESTIONS_SQL, 'x.intent_id::text'],
	['review', REVIEWS_SQL, 'x.intent_id::text'],
	['brake', BRAKE_SQL, 'NULL::text']
];

// No order: the board sorts by intent itself, and Neon then sends only the rows that changed.
export const FACTS_SQL = FACTS.map(
	([KIND, SQL, INTENT]) =>
		`SELECT ${INTENT} AS intent, '${KIND}'::text AS kind, row_to_json(x) AS data FROM (${SQL}) x`
).join('\nUNION ALL\n');

export const factOps = [
	defineOp({
		name: 'intent.live_facts',
		kind: 'query',
		description:
			'A live subscription to every fact the board shows beside an intent, as { intent, kind, data }: who holds it, its pull request, its agent, its open question, its review, and the brake on cloud workers.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: FACTS_SQL, params: [] })
	})
];
