import { agentName } from '../principal';
import * as z from 'zod';
import { intentKey, intentId, fenced, title, type Write, TXID, intentsAmong } from './intent-edit';
import { unproved } from './intent-checks';
import { attach, type ArtifactIn, artifactIn } from './artifacts';
import { SHORT_SESSION } from './tasks';
import { defineOp, OpError, type OpContext } from './registry';

/** I-275: the columns every reader gets of a trace record (t), causation and structured fields too. */
export const TRACE_COLUMNS = `t.id, t.kind, t.title, t.description, t.summary, t.outcome, ${SHORT_SESSION('t.session')} AS session,
	t.actor, t.agent, t.at, t.subject, t.cause, t.correlation, t.data`;

/** I-459: the delegation this session works on, as the trip its records belong to. */
const OWN_TASK = `(SELECT o.id FROM forge_outbox o WHERE o.kind IN ('start', 'tell')
 AND o.body->>'session' = $7::text AND o.body->>'intent' = ANY($9::uuid[]::text[]) ORDER BY o.seq DESC LIMIT 1)`;

/** Appends one trace record about the given entities, with its artifacts. */
export async function appendTrace(
	ctx: OpContext,
	t: {
		about: string[];
		kind: string;
		title: string;
		description?: string;
		summary?: string;
		outcome?: string;
		session?: string;
		artifacts?: ArtifactIn[];
		/** I-275: an actor instance (kind:key), the message that caused it, its trip, structured fields. */
		subject?: string;
		cause?: string;
		correlation?: string;
		data?: unknown;
	}
): Promise<Write> {
	const id = crypto.randomUUID();
	const [row] = await ctx.db.query<Write>(
		`WITH t AS (
		   INSERT INTO trace (id, kind, title, description, summary, outcome, session, actor, agent,
		                      subject, cause, correlation, data)
		   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $10, $11, $12, coalesce($13, ${OWN_TASK}), $14::jsonb) RETURNING id
		 ), r AS (
		   INSERT INTO ref (from_id, rel, to_id) SELECT DISTINCT $1::uuid, 'about', unnest($9::uuid[]) RETURNING 1
		 ) SELECT (SELECT id FROM t) AS id, ${TXID}`,
		[
			id,
			t.kind,
			// I-348: a record the server derives never fails its op on the trace's limits.
			t.title.slice(0, 200),
			(t.description ?? '').slice(0, 280),
			t.summary ?? '',
			t.outcome ?? 'ok',
			// I-459: the session that signed the call. A name in the input never stands in for it.
			ctx.user.session ?? t.session ?? null,
			ctx.user.name,
			t.about,
			ctx.user.agent ? agentName(ctx.user) : null,
			t.subject ?? null,
			t.cause ?? null,
			t.correlation ?? null,
			t.data === undefined ? null : JSON.stringify(t.data)
		]
	);
	let txid = row.txid;
	for (const r of t.artifacts ?? []) txid = (await attach(ctx, id, r)).txid;
	return { id, txid };
}

const traceKind = z.enum([
	'note',
	'tried',
	'rejected',
	'tested',
	'decided',
	'learned',
	'blocked',
	'measured',
	'state'
]);
// I-275: one read of the one trace. A subject's timeline (an actor instance by kind:key; an intent,
// post or any entity by its id, with the records about it) or a whole round trip by its correlation
// id, oldest first, filterable by kind. The flow view (I-263) and the watcher (I-271) read it.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A subject as the trace names it, and the entity id its about links point at, if any. */
async function subjectOf(ctx: OpContext, subject: string) {
	const intent = /^I-\d+$/.exec(subject);
	if (intent) {
		const id = await intentId(ctx, subject);
		return { name: `intent:${id}`, about: id };
	}
	const key = subject.slice(subject.indexOf(':') + 1);
	if (UUID.test(subject)) return { name: subject, about: subject };
	return { name: subject, about: UUID.test(key) ? key : null };
}

export async function traceOf(
	ctx: OpContext,
	i: { subject?: string; correlation?: string; kinds?: string[]; limit: number }
) {
	if (!i.subject === !i.correlation)
		throw new OpError(400, 'bad_input: give exactly one of subject and correlation');
	const s = i.subject ? await subjectOf(ctx, i.subject) : null;
	const records = await ctx.db.query(
		`SELECT * FROM (
		   SELECT ${TRACE_COLUMNS}, t.seq FROM trace t
		   WHERE (($1::text IS NOT NULL AND (t.subject = $1 OR t.id IN
		           (SELECT from_id FROM ref WHERE to_id = $2::uuid AND rel = 'about')))
		       OR ($3::uuid IS NOT NULL AND t.correlation = $3::uuid))
		     AND ($4::text[] IS NULL OR t.kind = ANY($4::text[]))
		   ORDER BY t.seq DESC LIMIT $5) r
		 ORDER BY r.seq`,
		[s?.name ?? null, s?.about ?? null, i.correlation ?? null, i.kinds ?? null, i.limit]
	);
	return {
		subject: s?.name ?? null,
		correlation: i.correlation ?? null,
		records: records.map(({ seq: _seq, ...r }) => r)
	};
}

export const traceOps = [
	defineOp({
		name: 'trace.append',
		kind: 'mutation',
		description:
			'Write one memory record at every checkpoint while working. Shape: kind (note, tried, rejected, tested, decided, learned, blocked, measured); title (one line, max 200: what happened or was decided); description (one line, max 280: why it matters); summary (Markdown, max 8000: context, what exactly happened or was measured, what it means next); outcome (ok, fail, open); artifacts (what it rests on that someone can open: links by url, files by blob hash; commits and PRs go in the text); about (the intent, plus any other intent, gate or entity it names, by id). A title that starts with READY also answers unproved: the todos without a proof, which is a gate the intent requires and the todo is linked to (ref.add from the todo, rel about, to the gate); name in the summary the test that proves each, or say that none does. Records are never edited.',
		input: z.object({
			intent: intentKey.optional(),
			about: z.array(z.uuid()).max(20).optional(),
			kind: traceKind.exclude(['state']),
			title: title(200),
			description: z.string().trim().max(280).optional(),
			summary: z.string().max(8000).optional(),
			outcome: z.enum(['ok', 'fail', 'open']).optional(),
			artifacts: z.array(artifactIn).max(20).optional(),
			session: z.string().max(200).optional()
		}),
		run: async (ctx, i) => {
			const about = [...(i.about ?? [])];
			if (i.intent !== undefined) about.unshift(await intentId(ctx, i.intent));
			if (!about.length) throw new OpError(400, 'bad_input: intent or about is required');
			const intents = await intentsAmong(ctx, about);
			return fenced(ctx, intents, async (ctx) => {
				const written = await appendTrace(ctx, { ...i, about });
				if (!/^READY\b/.test(i.title)) return written;
				return { ...written, unproved: await unproved(ctx, intents) };
			});
		}
	}),
	defineOp({
		name: 'trace.of',
		kind: 'query',
		description:
			"One subject's timeline or one round trip, from the one trace (I-275), oldest first: actor steps (kind step: data holds the actor kind and key, message type, from and to state, effects, sent, outcome, error, ms, attempt, caused_by), checkpoints, state moves and verdicts. Give subject (an actor instance as kind:key, such as intent:<id>; an intent as I-<n>; or any entity's id) or correlation (a round trip's root message id, as each record's correlation says). kinds filters; limit keeps the newest that many (default 200).",
		input: z.object({
			subject: z.string().min(1).max(320).optional(),
			correlation: z.uuid().optional(),
			kinds: z.array(z.string().min(1).max(20)).max(10).optional(),
			limit: z.number().int().min(1).max(1000).default(200)
		}),
		run: (ctx, i) => traceOf(ctx, i)
	})
];
