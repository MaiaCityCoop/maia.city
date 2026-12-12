// Intents and the universal entities they reference. Nothing here is owned by an
// intent: todos, artifacts, trace records and gates stand alone and are connected
// through `ref` (from) -[rel]-> (to).
import * as z from 'zod';
import { names, overlapping, touchesOf } from '../overlaps';
import { tx } from './brain-store';
import { CLAIM_LOCK, inTransaction, transaction } from './tx';
import { intentTwins } from './duplicates';
import { recheckTodo } from './judge-check';
import { UNMET, waitsOf } from './needs';
import { openWork } from './open-work';
import {
	BUILDING,
	forward,
	HOLDABLE,
	IS_DELIVERED,
	IS_OPEN,
	isDelivered,
	type IntentState,
	MOVE_SQL,
	STATE_IS,
	STATE_IN,
	STATE_NOT_IN,
	STATES,
	UNBUILT
} from '../intent-lifecycle';
import { defineOp, OpError, type OpContext, one } from './registry';
import { offsetOf, paged, PAGING } from './page';
import { thumbnailFor } from './thumbnails';
import { storeBlob } from './blob-store';

// I-284: the blob store moved to its own module (thumbnails needs it too); its old importers keep
// reading it here.
export { blobHash, storeBlob } from './blob-store';

/** I-162: how many free intents of each kind (delegated to Claude, other) intent.queue returns. */
const QUEUE_EACH = 20;
type QueueRow = {
	id: string;
	name: string;
	title: string;
	state: string;
	delegate_to: string | null;
};

/** Every write returns the id of its transaction, so clients can wait until it has synced. */
const TXID = 'pg_current_xact_id()::text AS txid';
export type Write = { id: string; txid: string };

// I-294: the lifecycle is declared once; its old importers keep reading it here.
export { HOLDABLE, STATES, type IntentState } from '../intent-lifecycle';

export interface Intent {
	id: string;
	seq: number;
	title: string;
	description: string;
	goal: string;
	research: string;
	state: IntentState;
	position: number;
	branch: string | null;
	pr_number: number | null;
	created_at: string;
	updated_at: string;
	state_since: string;
}

export const REQUIRES_SQL = `SELECT from_id, to_id FROM ref WHERE rel = 'requires' ORDER BY from_id, to_id`;
/** I-8: held claims for the board. No now() in a live query: the client compares expires_at. */
export const CLAIMS_SQL = `SELECT intent_id, agent, actor, claimed_at, expires_at FROM claim
	WHERE holder IS NOT NULL ORDER BY intent_id`;
/**
 * I-226: whether gate g is green for intent i (null when never measured there): one rule for
 * intent.get and intent.progress. Its newest verdict on the tree that carries the intent: before
 * merge its own PR (main while it has none), after merge main, next or live; and only of the
 * version it relies on, the one it proposes or else the active one. Another intent's PR or
 * version never moves this intent's bar. A constant fragment: values go in as $n.
 */
const OWN_PASS = `(SELECT v.pass FROM verdict v
	WHERE v.gate_id = g.id
	  AND v.def_hash = coalesce((SELECT c.def_hash FROM gate_change c
	                             WHERE c.intent_id = i.id AND c.gate_id = g.id), g.def_hash)
	  AND CASE WHEN ${IS_DELIVERED('i.state')}
	           THEN v.ref IN ('refs/heads/main', 'refs/heads/next', 'refs/heads/live')
	           WHEN i.pr_number IS NOT NULL THEN v.pr_number = i.pr_number
	           ELSE v.ref = 'refs/heads/main' END
	ORDER BY v.at DESC LIMIT 1)`;
const COUNTS = `(SELECT count(*)::int FROM ref r JOIN gate g ON g.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'requires') AS gates,
				        (SELECT count(*)::int FROM ref r JOIN gate g ON g.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'requires' AND ${OWN_PASS} IS TRUE) AS green,
				        (SELECT count(*)::int FROM ref r JOIN todo t ON t.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'todo') AS todos,
				        (SELECT count(*)::int FROM ref r JOIN todo t ON t.id = r.to_id
				          WHERE r.from_id = i.id AND r.rel = 'todo' AND t.done) AS done`;
export const BOARD_SQL = `SELECT i.id, i.seq, i.title, i.description, i.state, i.position, i.branch, i.pr_number,
i.updated_at, i.state_since, i.delegate_to, i.needs_decision,
d.phase, d.state AS revision_state,
(SELECT json_agg(json_build_object('name','I-' || x.seq,'level',n.level,'state',x.state) ORDER BY x.seq)
 FROM intent_need n JOIN intent x ON x.id=n.need_id
 WHERE n.intent_id=i.id AND ${STATE_IN('i.state', HOLDABLE)} AND ${UNMET}) AS waits,
(SELECT row_to_json(c) FROM (SELECT ${COUNTS}) c) AS progress
FROM intent i LEFT JOIN delivery.board d ON d.intent=i.id WHERE ${IS_OPEN('i.state')} ORDER BY i.position,i.seq`;
/** I-181: every column of an intent row, named (no SELECT *). */
const INTENT_ROW =
	'id, seq, title, description, goal, research, state, position, branch, pr_number, created_by, created_at, updated_at, state_since, merge_sha, delegate_to, delegated_at, needs_decision, queued_at, next_at';

const state = z.enum(STATES);
const title = (max: number) => z.string().trim().min(1).max(max);
const markdown = z.string().max(200_000);
/** An intent by its id, or by its short name ("I-12", "12"). */
export const intentKey = z.union([z.uuid(), z.string().regex(/^(I-)?\d+$/i), z.number().int()]);
const uuid = z.uuid();

// I-37: the goal says how first principles apply: a "## First principles" heading with text under it.
const FIRST_PRINCIPLES = /^##[ \t]+first principles[ \t]*$((?:\n(?!#).*)*)/im;
const hasFirstPrinciples = (goal: string) => /\S/.test(FIRST_PRINCIPLES.exec(goal)?.[1] ?? '');

export async function intentId(ctx: OpContext, key: z.infer<typeof intentKey>): Promise<string> {
	const s = String(key);
	if (z.uuid().safeParse(s).success) return s;
	const row = await one(
		ctx.db.query<{ id: string }>('SELECT id FROM intent WHERE seq = $1', [
			Number(s.replace(/^I-/i, ''))
		])
	);
	return row.id;
}

/** Links two entities; harmless if the link exists. Returns the txid. */
export async function link(ctx: OpContext, from: string, rel: string, to: string) {
	const [row] = await ctx.db.query<{ txid: string }>(
		`INSERT INTO ref (from_id, rel, to_id, position)
		 VALUES ($1, $2, $3, (SELECT coalesce(max(position), 0) + 1 FROM ref WHERE from_id = $1 AND rel = $2))
		 ON CONFLICT DO NOTHING RETURNING ${TXID}`,
		[from, rel, to]
	);
	if (row) return row.txid;
	const [now] = await ctx.db.query<{ txid: string }>(`SELECT ${TXID}`);
	return now.txid;
}

/**
 * I-91: a delivered intent's gates are measured by every run (plannedGates), so unlinking one
 * would drop it outside the intent pipeline. Such a gate goes by a retirement merged on an intent.
 */
async function refuseDelivered(ctx: OpContext, intent: string) {
	const [row] = await ctx.db.query(
		`SELECT 1 FROM intent WHERE id = $1 AND ${IS_DELIVERED('state')}`,
		[intent]
	);
	if (row) throw new OpError(403, 'gate_pipeline: retire the gate on an intent instead');
}

/** An artifact to create: exactly one of a link (url) and a stored file (blob_hash). */
type ArtifactIn = {
	kind: string;
	title: string;
	note?: string;
	url?: string;
	blob_hash?: string;
};

/** I-192: the artifacts a record links to (an intent's, a trace record's): files and links only. */
const REFERENCED = (
	FROM: '$1' | 't.id'
) => `SELECT s.id, s.kind, s.title, s.note, s.url, s.blob_hash, x.position
	 FROM ref x JOIN artifact s ON s.id = x.to_id
	 WHERE x.from_id = ${FROM} AND x.rel = 'artifact'`;

/**
 * Stores an artifact and links it to `owner`. I-192: an artifact is a file we store or a link
 * elsewhere; an intent or a gate is named with an about link, never stored as an artifact.
 */
export async function attach(ctx: OpContext, owner: string | null, r: ArtifactIn): Promise<Write> {
	if ([r.url, r.blob_hash].filter((v) => v !== undefined).length !== 1)
		throw new OpError(400, 'bad_input: give exactly one of url, blob_hash');
	// I-284: an image gets its thumbnail as it is added, so the list shows the picture at once.
	const thumbnail = r.blob_hash ? await thumbnailFor(ctx, r.blob_hash) : null;
	const [w] = await ctx.db.query<Write>(
		`INSERT INTO artifact (id, kind, title, note, url, blob_hash, thumbnail_hash, created_by)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, ${TXID}`,
		[
			crypto.randomUUID(),
			r.kind,
			r.title,
			r.note ?? '',
			r.url ?? null,
			r.blob_hash ?? null,
			thumbnail,
			ctx.user.id
		]
	);
	if (!owner) return w;
	return { id: w.id, txid: await link(ctx, owner, 'artifact', w.id) };
}

/** Who holds a claim (I-8): an agent's MCP session, else the account. */
export const holderOf = (ctx: OpContext) => ctx.user.session ?? `user:${ctx.user.id}`;

/** I-8: how long a claim lasts without a heartbeat or an edit by its holder. */
export const LEASE_S = 600;

/**
 * I-245: a claim lives only while its intent is in work. A move out of the working states (merged,
 * archived) or back from them (a hand-back) ends whatever claim is held, on the server, whoever
 * moved it, so every client gets G-91 without doing anything. Called before the state record so
 * that record stays the newest (G-21).
 */
async function endClaim(ctx: OpContext, id: string, from: string, to: string) {
	if (HOLDABLE.includes(from) && HOLDABLE.includes(to)) return;
	const [c] = await ctx.db.query<{ agent: string | null; actor: string | null }>(
		`UPDATE claim SET holder = NULL, expires_at = now()
		 WHERE intent_id = $1 AND holder IS NOT NULL AND expires_at > now()
		 RETURNING agent, actor`,
		[id]
	);
	if (c)
		await appendTrace(ctx, {
			about: [id],
			kind: 'note',
			title: `Claim of ${c.agent ?? c.actor ?? 'a session'} ended: ${to}`,
			description: 'The intent left the working states; the next session claims it freely (I-245).'
		});
}

type Holding = { holder: string; agent: string | null; actor: string | null; expires_at: string };

/**
 * I-201: one intent, one builder. While another session's lease on an intent runs, nobody else
 * edits it (goal, state, todos, trace, gates): refused with claimed, naming who holds it, so a
 * second session stops before its first edit. Talk to the holder with intent.message. The
 * holder's own edit is a heartbeat: it renews the lease, so the claim lasts the whole build.
 * I-289: it runs inside the edit's transaction, holding each intent's claim lock shared until the
 * edit commits, so no claim lands between the check and the edit; use fenced or editing.
 */
export async function fence(ctx: OpContext, ids: string[]) {
	if (!inTransaction(ctx))
		throw new Error('fence runs inside the transaction of the edit it guards (I-289)');
	if (!ids.length) return;
	await ctx.db.query(
		`SELECT pg_advisory_xact_lock_shared(${CLAIM_LOCK('id')})
		 FROM (SELECT DISTINCT unnest($1::uuid[])::text AS id ORDER BY 1) ids`,
		[ids]
	);
	const held = await ctx.db.query<Holding>(
		`/* fence */ SELECT c.holder, c.agent, c.actor, c.expires_at FROM claim c JOIN intent i ON i.id = c.intent_id
		 WHERE c.intent_id = ANY($1::uuid[]) AND c.holder IS NOT NULL AND c.expires_at > now()
		   AND i.state = ANY($2::text[])`,
		[ids, HOLDABLE]
	);
	const other = held.find((c) => c.holder !== holderOf(ctx));
	if (other)
		throw new OpError(
			403,
			`claimed: ${other.agent ?? other.actor ?? 'another session'} builds this intent (lease until ${new Date(other.expires_at).toISOString()}); stop before any edit and leave a message with intent.message instead (I-201)`
		);
	if (held.length)
		await ctx.db.query(
			`UPDATE claim SET expires_at = greatest(expires_at, now() + make_interval(secs => $3))
			 WHERE intent_id = ANY($1::uuid[]) AND holder = $2
			   AND intent_id IN (SELECT id FROM intent WHERE state = ANY($4::text[]))`,
			[ids, holderOf(ctx), LEASE_S, HOLDABLE]
		);
}

/** I-289: fn, with the fence's check on these intents, in one transaction. */
export const fenced = <T>(ctx: OpContext, ids: string[], fn: (ctx: OpContext) => Promise<T>) =>
	transaction(ctx, async (t) => {
		await fence(t, ids);
		return fn(t);
	});

/** The edit of the intent a key names, once fence lets this session make it (I-201, I-289). */
export async function editing<T>(
	ctx: OpContext,
	key: z.infer<typeof intentKey>,
	fn: (ctx: OpContext, id: string) => Promise<T>
) {
	const id = await intentId(ctx, key);
	return fenced(ctx, [id], (t) => fn(t, id));
}

/** The intents among these ids (a ref's from, a todo's owners), for fence. */
export async function intentsAmong(ctx: OpContext, ids: string[]) {
	const rows = await ctx.db.query<{ id: string }>(
		'SELECT id FROM intent WHERE id = ANY($1::uuid[])',
		[ids]
	);
	return rows.map((r) => r.id);
}

/** The intents a todo belongs to, for fence. */
async function todoOwners(ctx: OpContext, todo: string) {
	const rows = await ctx.db.query<{ id: string }>(
		`SELECT r.from_id AS id FROM ref r JOIN intent i ON i.id = r.from_id
		 WHERE r.to_id = $1 AND r.rel = 'todo'`,
		[todo]
	);
	return rows.map((r) => r.id);
}

/**
 * I-204: a claimed intent takes a PR by its title only when the PR comes from the branch its
 * holder set on it (intent.update branch, which only the holder may write since I-201). Another
 * session's PR naming it is left unlinked, and the intent's trace says so.
 */
async function notTheHolders(ctx: OpContext, seq: string, pr: number, branch: string | null) {
	const [c] = await ctx.db.query<{ id: string; branch: string | null; by: string }>(
		`SELECT i.id, i.branch, coalesce(c.agent, c.actor, 'another session') AS by
		 FROM intent i JOIN claim c ON c.intent_id = i.id
		 WHERE i.seq = $1 AND i.pr_number IS NULL AND c.holder IS NOT NULL AND c.expires_at > now()`,
		[seq]
	);
	if (!c || (c.branch && c.branch === branch)) return false;
	await appendTrace(ctx, {
		about: [c.id],
		kind: 'note',
		title: `PR #${pr} names this intent but was not linked`,
		description: `${c.by} holds the claim on branch ${c.branch ?? '(none set)'}; the PR comes from ${branch ?? 'an unknown branch'} (I-204).`,
		outcome: 'open'
	});
	return true;
}

/** True while the caller holds a running claim on the intent. */
async function holds(ctx: OpContext, id: string) {
	const [c] = await ctx.db.query(
		'SELECT 1 FROM claim WHERE intent_id = $1 AND holder = $2 AND expires_at > now()',
		[id, holderOf(ctx)]
	);
	return !!c;
}

type Overlap = { intent: string; title: string; state: string; paths: string[]; named: boolean };

/** I-62: where this goal's file list meets the lists of intents in defined or working. */
export async function overlapsOf(ctx: OpContext, id: string, goal: string) {
	const mine = touchesOf(goal);
	if (!mine.length) return { touches: mine, overlaps: [] as Overlap[] };
	const others = await ctx.db.query<{ name: string; title: string; state: string; goal: string }>(
		`SELECT 'I-' || seq AS name, title, state, goal FROM intent
		 WHERE id <> $1 AND ${STATE_IN('state', BUILDING)} ORDER BY seq`,
		[id]
	);
	const overlaps = others
		.map((o) => ({
			intent: o.name,
			title: o.title,
			state: o.state,
			paths: overlapping(mine, touchesOf(o.goal)),
			named: names(goal, o.name)
		}))
		.filter((o) => o.paths.length);
	return { touches: mine, overlaps };
}

/**
 * Moves an intent from the state its caller read to another and records it on its trace, with the
 * reason. Compare-and-set (I-294): when the intent has already left from (a promotion, another
 * pass), nothing moves, nothing is traced, and it answers null.
 */
export async function moveIntent(
	ctx: OpContext,
	id: string,
	from: string,
	to: string,
	why: string
) {
	const [moved] = await ctx.db.query<Write>(MOVE_SQL, [id, from, to, null]);
	if (!moved) return null;
	await endClaim(ctx, id, from, to);
	if (from !== to && isDelivered(to)) {
		// I-260: it landed (or reached live); the delegations that waited for it may start. I-265:
		// its own actor hears it landed. Before the state record, which stays the newest (G-21).
		// worker.ts imports this module, so it is loaded when an intent moves that far.
		const { startFreed } = await import('./worker');
		await startFreed(ctx, id, from, to);
	}
	const done = await appendTrace(ctx, {
		about: [id],
		kind: 'state',
		title: `${from} -> ${to}`,
		description: why
	});
	return done;
}

/** Appends one trace record about the given entities, with its artifacts. */
/**
 * What a PR opening does to its intent: the delegation ends (I-43), the work continues on the PR,
 * and a defined intent moves to working (I-58). One copy for intent.update and the gate plan.
 */
async function prOpened(
	ctx: OpContext,
	id: string,
	pr: number,
	state: string,
	wasDelegated: string | null
) {
	if (wasDelegated)
		await appendTrace(ctx, {
			about: [id],
			kind: 'note',
			title: `Delegation cleared: PR #${pr} opened`,
			description: `Was delegated to ${wasDelegated}; the work continues on the PR.`
		});
	// I-265: its actor hears it, so the flow says working. worker.ts imports this module.
	const { tellIntents } = await import('./worker');
	await tellIntents(ctx, [{ key: id, type: 'linked', payload: { pr } }]);
	if (state === 'defined') return moveIntent(ctx, id, 'defined', 'working', `PR #${pr} opened`);
	return null;
}

/** I-161: the intent a PR title names at its end, "... (I-123)". */
export const intentOfTitle = (title: string) => /\(I-(\d+)\)\s*$/.exec(title)?.[1] ?? null;

/**
 * I-161, I-256: links a PR to the intent its title names, when that intent is defined or working,
 * or an idea delegated to Claude (its worker defines it on the draft), and has no PR yet. GitHub's
 * pull_request delivery calls it first; the PR's first gate run is the fallback for a lost one.
 * Returns the intent's id, or null when the title names none that may take it.
 */
export async function linkPrByTitle(
	ctx: OpContext,
	pr: number,
	title: string,
	branch: string | null,
	by = 'The first gate run'
) {
	const seq = intentOfTitle(title);
	if (!seq) return null;
	if (await notTheHolders(ctx, seq, pr, branch)) return null;
	const [w] = await ctx.db.query<{ id: string; state: string; was_delegated: string | null }>(
		`WITH before AS (SELECT id, delegate_to FROM intent WHERE seq = $1)
		 UPDATE intent SET pr_number = $2, delegate_to = NULL, delegated_at = NULL, updated_at = now()
		 WHERE seq = $1 AND pr_number IS NULL
		   AND (${STATE_IN('state', BUILDING)} OR (${STATE_IS('state', 'idea')} AND delegate_to = 'claude'))
		 RETURNING id, state, (SELECT delegate_to FROM before) AS was_delegated`,
		[seq, pr]
	);
	if (!w) return null;
	await appendTrace(ctx, {
		about: [w.id],
		kind: 'note',
		title: `PR #${pr} linked by its title`,
		description: `${by} found no intent with this PR and took the one its title names.`
	});
	await prOpened(ctx, w.id, pr, w.state, w.was_delegated);
	return w.id;
}

/** I-275: the columns every reader gets of a trace record (t), causation and structured fields too. */
export const TRACE_COLUMNS = `t.id, t.kind, t.title, t.description, t.summary, t.outcome, t.session,
	t.actor, t.agent, t.at, t.subject, t.cause, t.correlation, t.data`;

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
		   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $10, $11, $12, $13, $14::jsonb) RETURNING id
		 ), r AS (
		   INSERT INTO ref (from_id, rel, to_id) SELECT $1, 'about', unnest($9::uuid[]) RETURNING 1
		 ) SELECT (SELECT id FROM t) AS id, ${TXID}`,
		[
			id,
			t.kind,
			// I-348: a record the server derives never fails its op on the trace's limits.
			t.title.slice(0, 200),
			(t.description ?? '').slice(0, 280),
			t.summary ?? '',
			t.outcome ?? 'ok',
			// Agents: the MCP session; a session the agent names itself still wins.
			t.session ?? (ctx.user.agent ? (ctx.user.session ?? null) : null),
			ctx.user.name,
			t.about,
			ctx.user.agent ? (ctx.user.client ?? null) : null,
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
export const artifactKind = z.enum([
	'paper',
	'article',
	'doc',
	'issue',
	'design',
	'file',
	'code',
	'video',
	'image',
	'other'
]);
/**
 * I-192: a link into our own repository (a PR, a commit, a CI run) is not an artifact: the PR is
 * the intent's pr_number, the commit is the verdict's, and the text of a trace record names them.
 */
export const artifactUrl = z
	.url()
	.regex(/^https?:\/\//)
	.max(2000)
	.refine((u) => !/^https?:\/\/(www\.)?github\.com\/MaiaCityCoop\/maia\.city(\/|$|[?#])/i.test(u), {
		message:
			'our repository is not an artifact: set the PR on the intent (pr_number), name commits in the text'
	});
/** What a new artifact points at: a link (url) or a stored file (blob_hash), exactly one. */
const artifactIn = z.object({
	kind: artifactKind,
	title: title(200),
	note: z.string().max(1000).optional(),
	url: artifactUrl.optional(),
	blob_hash: z
		.string()
		.regex(/^[0-9a-f]{64}$/)
		.optional()
});

export const intentOps = [
	// --- Reading -------------------------------------------------------------
	defineOp({
		name: 'intent.list',
		kind: 'query',
		description:
			'All intents that are not archived, ordered by position, with how many gates each references, whether it is delegated (delegate_to, delegated_at), the question it waits on a person for (needs_decision) and who holds its claim (claim_agent, claim_actor, claimed_at, claim_expires_at). Pass archived: true for the archived ones instead.' +
			PAGING(100),
		input: z.object({ archived: z.boolean().optional(), ...paged(500, 500) }),
		run: (ctx, { archived, limit, cursor }) =>
			ctx.db.query(
				`SELECT i.id, 'I-' || i.seq AS name, i.title, i.description, i.state, i.position, i.branch,
				        i.pr_number, i.state_since, i.delegate_to, i.delegated_at, i.needs_decision, i.queued_at, i.next_at,
				        (SELECT count(*)::int FROM ref r WHERE r.from_id = i.id AND r.rel = 'requires') AS gates,
				        c.agent AS claim_agent, c.actor AS claim_actor, c.claimed_at, c.expires_at AS claim_expires_at
				 FROM intent i
				 LEFT JOIN claim c ON c.intent_id = i.id AND c.holder IS NOT NULL AND c.expires_at > now()
				 WHERE (${STATE_IS('i.state', 'archived')}) = $1 ORDER BY i.position, i.seq LIMIT $2 OFFSET $3`,
				[archived ?? false, limit, offsetOf(cursor)]
			)
	}),
	defineOp({
		name: 'intent.queue',
		kind: 'query',
		description:
			"The work queue a worker reads (I-162): the free intents, unlanded, unclaimed, with no PR and no open question, at most 20 delegated to Claude and 20 others, each with only id, name, title, state, delegate_to and the intents it still waits for (needs: its intent.needs not yet at their level, I-260); pending, all of those together; and with intent, that one intent's state and pr_number (held). Small whatever the board's size: the maia mod's $.mcp.call refuses a result over the engine's tool-result limit, which intent.list passed at 149 intents.",
		input: z.object({ intent: uuid.optional() }),
		run: async (ctx, { intent }) => {
			const rows = await ctx.db.query<QueueRow & { rank: number }>(
				`SELECT * FROM (
				   SELECT i.id, 'I-' || i.seq AS name, i.title, i.state, i.delegate_to,
				          row_number() OVER (PARTITION BY i.delegate_to IS NOT DISTINCT FROM 'claude'
				                             ORDER BY i.position, i.seq) AS rank
				   FROM intent i
				   WHERE ${STATE_IN('i.state', HOLDABLE)} AND i.pr_number IS NULL
				     AND i.needs_decision IS NULL
				     AND NOT EXISTS (SELECT 1 FROM claim c WHERE c.intent_id = i.id
				                     AND c.holder IS NOT NULL AND c.expires_at > now())
				 ) q WHERE q.rank <= $1 ORDER BY q.rank, q.name`,
				[QUEUE_EACH]
			);
			// I-260: each with what it still waits for, from its needs (intent.needs).
			const waits = await waitsOf(
				ctx,
				rows.map((r) => r.id)
			);
			const intents = rows.map(({ rank: _rank, ...r }) => ({
				...r,
				needs: (waits.get(r.id) ?? []).map((w) => w.name)
			}));
			const pending = [...new Set(intents.flatMap((i) => i.needs))];
			const [held] = intent
				? await ctx.db.query<{ id: string; name: string; state: string; pr_number: number | null }>(
						`SELECT id, 'I-' || seq AS name, state, pr_number::int AS pr_number FROM intent WHERE id = $1`,
						[intent]
					)
				: [];
			return { intents, pending, ...(intent && { held: held ?? null }) };
		}
	}),
	defineOp({
		name: 'intent.live',
		kind: 'query',
		description: 'A live subscription to the intent board for the browser.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: BOARD_SQL, params: [] })
	}),
	defineOp({
		name: 'intent.live_gates',
		kind: 'query',
		description: 'A live subscription to which gates each intent requires, for the board.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: REQUIRES_SQL, params: [] })
	}),
	defineOp({
		name: 'intent.live_claims',
		kind: 'query',
		description: 'A live subscription to who holds which intent, for the board.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: CLAIMS_SQL, params: [] })
	}),
	// I-87: the same counts as the board, for callers without a subscription.
	defineOp({
		name: 'intent.progress',
		kind: 'query',
		description:
			"Each open intent's progress counts by id: its own gates, how many of them are green (I-226: newest verdict passed on its own tree, its PR before merge and main, next or live after, for the gate version it relies on), its todos and how many are done. The board draws them with the same rule as the detail page.",
		input: z.object({}),
		run: async (ctx) => {
			const rows = await ctx.db.query<{
				id: string;
				gates: number;
				green: number;
				todos: number;
				done: number;
			}>(`SELECT i.id, ${COUNTS} FROM intent i WHERE ${IS_OPEN('i.state')}`);
			return Object.fromEntries(rows.map(({ id, ...c }) => [id, c]));
		}
	}),
	defineOp({
		name: 'intent.get',
		kind: 'query',
		description:
			'One intent with everything it references: todos, artifacts, trace (newest first), its own gates and the global gates. Read this before working on an intent.',
		input: z.object({ intent: intentKey }),
		run: async (ctx, input) => {
			const id = await intentId(ctx, input.intent);
			const intent = await one(
				ctx.db.query<Intent>(`SELECT ${INTENT_ROW} FROM intent WHERE id = $1`, [id])
			);
			const [todos, artifacts, trace, gates, [claim], referenced_by] = await Promise.all([
				ctx.db.query(
					`SELECT t.id, t.title, t.done, t.dropped FROM ref r JOIN todo t ON t.id = r.to_id
					 WHERE r.from_id = $1 AND r.rel = 'todo' ORDER BY r.position`,
					[id]
				),
				ctx.db.query(
					`SELECT s.id, s.kind, s.title, s.note, s.url, s.blob_hash,
					        b.size::int AS blob_size, b.content_type AS blob_type
					 FROM (${REFERENCED('$1')}) s LEFT JOIN blob b ON b.hash = s.blob_hash ORDER BY s.position`,
					[id]
				),
				ctx.db.query(
					`SELECT ${TRACE_COLUMNS},
					        coalesce((SELECT json_agg(json_build_object('id', s.id, 'kind', s.kind, 'title', s.title,
					                    'note', s.note, 'url', s.url, 'blob_hash', s.blob_hash) ORDER BY s.position)
					                  FROM (${REFERENCED('t.id')}) s), '[]') AS artifacts
					 FROM ref r JOIN trace t ON t.id = r.from_id
					 WHERE r.to_id = $1 AND r.rel = 'about' ORDER BY t.at DESC, t.seq DESC LIMIT 500`,
					[id]
				),
				ctx.db.query(
					`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, g.runner, g.spec, g.rule,
					        g.strength, g.scope, g.baseline,
					        (SELECT s.name FROM skill s WHERE s.id = g.skill_id) AS skill,
					        EXISTS (SELECT 1 FROM ref r WHERE r.from_id = $1 AND r.rel = 'requires' AND r.to_id = g.id) AS required,
					        ${OWN_PASS} AS pass
					 FROM gate g JOIN intent i ON i.id = $1
					 WHERE (g.scope = 'global' AND g.state = 'active')
					    OR g.id IN (SELECT to_id FROM ref WHERE from_id = $1 AND rel = 'requires')
					 ORDER BY g.scope DESC, g.seq`,
					[id]
				),
				// I-8: who holds the intent now (a lapsed lease holds nothing).
				ctx.db.query(
					`SELECT holder AS session, agent, actor, token::int AS token, claimed_at, expires_at
					 FROM claim WHERE intent_id = $1 AND holder IS NOT NULL AND expires_at > now()`,
					[id]
				),
				// I-88, I-192: the other side of an about link: intents that name this one, directly or
				// in one of their trace records.
				ctx.db.query(
					`SELECT DISTINCT i.id, 'I-' || i.seq AS name, i.title, i.seq FROM ref r
					 JOIN intent i ON i.id = r.from_id
					   OR i.id IN (SELECT a.to_id FROM ref a WHERE a.from_id = r.from_id AND a.rel = 'about')
					 WHERE r.to_id = $1 AND r.rel = 'about' AND i.id <> $1 ORDER BY i.seq`,
					[id]
				)
			]);
			return {
				...intent,
				name: `I-${intent.seq}`,
				claim: claim ?? null,
				todos,
				artifacts,
				trace,
				gates,
				referenced_by
			};
		}
	}),

	// --- Intents -------------------------------------------------------------
	defineOp({
		name: 'intent.create',
		kind: 'mutation',
		description:
			'Add an intent at the end of its column (state "idea" unless given). goal and research are Markdown.',
		input: z.object({
			id: uuid.optional(),
			title: title(120),
			description: z.string().trim().max(280).optional(),
			goal: markdown.optional(),
			research: markdown.optional(),
			state: state.optional()
		}),
		run: async (ctx, i) => {
			const w = await one(
				ctx.db.query<Write>(
					`INSERT INTO intent (id, title, description, goal, research, state, position, created_by)
					 VALUES ($1, $2, $3, $4, $5, $6, (SELECT coalesce(max(position), 0) + 1 FROM intent), $7)
					 RETURNING id, ${TXID}`,
					[
						i.id ?? crypto.randomUUID(),
						i.title,
						i.description ?? '',
						i.goal ?? '',
						i.research ?? '',
						i.state ?? 'idea',
						ctx.user.id
					]
				)
			);
			// I-86: an intent with the same title already open is reported for reuse, not merged.
			return { ...w, duplicates: await intentTwins(ctx, w.id, i.title) };
		}
	}),
	defineOp({
		name: 'intent.update',
		kind: 'mutation',
		description:
			"Change an intent's fields (not its state: use intent.move). Pass null for branch or pr_number to clear them. Setting pr_number on a defined intent moves it to working: an open PR is work in progress.",
		input: z.object({
			intent: intentKey,
			title: title(120).optional(),
			description: z.string().trim().max(280).optional(),
			goal: markdown.optional(),
			research: markdown.optional(),
			position: z.number().optional(),
			branch: z.string().max(200).nullable().optional(),
			pr_number: z.number().int().positive().nullable().optional()
		}),
		run: async (ctx, i) => {
			return editing(ctx, i.intent, async (ctx, id) => {
				// I-43: an open PR ends the delegation; the agent's work now lives on the PR.
				const [w] = await ctx.db.query<Write & { was_delegated: string | null; state: string }>(
					`WITH before AS (SELECT delegate_to FROM intent WHERE id = $1)
				 UPDATE intent SET title = coalesce($2, title), description = coalesce($3, description),
				   goal = coalesce($4, goal), research = coalesce($5, research),
				   position = coalesce($6, position),
				   branch = CASE WHEN $7::boolean THEN $8::text ELSE branch END,
				   pr_number = CASE WHEN $9::boolean THEN $10::int ELSE pr_number END,
				   delegate_to = CASE WHEN $10::int IS NOT NULL THEN NULL ELSE delegate_to END,
				   delegated_at = CASE WHEN $10::int IS NOT NULL THEN NULL ELSE delegated_at END,
				   updated_at = now()
				 WHERE id = $1
				 RETURNING id, state, ${TXID}, (SELECT delegate_to FROM before) AS was_delegated`,
					[
						id,
						i.title ?? null,
						i.description ?? null,
						i.goal ?? null,
						i.research ?? null,
						i.position ?? null,
						i.branch !== undefined,
						i.branch ?? null,
						i.pr_number !== undefined,
						i.pr_number ?? null
					]
				);
				if (!w) throw new OpError(404, 'not_found');
				if (!i.pr_number) return { id: w.id, txid: w.txid };
				const moved = await prOpened(ctx, id, i.pr_number, w.state, w.was_delegated);
				return { id: w.id, txid: moved?.txid ?? w.txid };
			});
		}
	}),
	defineOp({
		name: 'intent.move',
		kind: 'mutation',
		description:
			'Move an intent to another state (idea, defined, working, merged, proposal, shipping, live, archived; merged: on main, and while next checks it; proposal: the checks on next passed, waiting for the passkey signature; shipping: signed, the release to live is running). Writes a "state" record to its trace; give why to say the reason. Leaving idea for anything but archived needs the intent defined: research, a goal with a non-empty "## First principles" section (what it cuts, unifies and rebuilds from verified ground), at least one referenced gate (written as a failing test first) and at least one todo; otherwise it fails with not_defined naming what is missing. Moved to defined by the session that holds its claim, it goes on to working; that session must list the files it will touch in a "## Touches" section of the goal. Use intent.overlaps for advisory coordination. Shared files never reserve work.',
		input: z.object({
			intent: intentKey,
			state,
			why: z.string().trim().max(200).optional(),
			position: z.number().optional()
		}),
		run: async (ctx, i) => {
			return editing(ctx, i.intent, async (ctx, id) => {
				const before = await one(
					ctx.db.query<{
						state: string;
						research: string;
						goal: string;
						gates: number;
						todos: number;
					}>(
						`SELECT i.state, i.research, i.goal,
				        (SELECT count(*)::int FROM ref r WHERE r.from_id = i.id AND r.rel = 'requires') AS gates,
				        (SELECT count(*)::int FROM ref r WHERE r.from_id = i.id AND r.rel = 'todo') AS todos
				 FROM intent i WHERE i.id = $1`,
						[id]
					)
				);
				// An idea becomes defined only with research, a goal that says how first principles apply,
				// written gates and todos (G-10, G-11, I-37).
				if (before.state === 'idea' && i.state !== 'idea' && i.state !== 'archived') {
					const missing = [
						!before.research.trim() && 'research',
						!before.goal.trim() && 'goal',
						before.goal.trim() &&
							!hasFirstPrinciples(before.goal) &&
							'a first principles section in the goal',
						before.gates === 0 && 'a referenced gate',
						before.todos === 0 && 'a todo'
					].filter(Boolean);
					if (missing.length) throw new OpError(400, `not_defined: missing ${missing.join(', ')}`);
					if (!touchesOf(before.goal).length && (await holds(ctx, id)))
						throw new OpError(
							400,
							'not_defined: missing a ## Touches section listing the files it will touch'
						);
				}
				if (forward(before.state, i.state)) {
					const open = await openWork(ctx, id);
					if (open.length) throw new OpError(400, `open_work: ${open.join('; ')}`);
				}
				const [w] = await ctx.db.query<Write>(MOVE_SQL, [
					id,
					before.state,
					i.state,
					i.position ?? null
				]);
				if (!w) throw new OpError(400, 'conflict: the intent moved meanwhile; read it again');
				if (before.state === i.state) return w;
				await endClaim(ctx, id, before.state, i.state);
				const t = await appendTrace(ctx, {
					about: [id],
					kind: 'state',
					title: `${before.state} -> ${i.state}`,
					description: i.why
				});
				// I-58: the session that defined what it holds builds on; Define is for being defined.
				if (i.state !== 'defined' || !(await holds(ctx, id))) return { id, txid: t.txid };
				const on = await moveIntent(ctx, id, 'defined', 'working', 'Defined by its claim holder');
				return { id, txid: (on ?? t).txid };
			});
		}
	}),

	defineOp({
		name: 'intent.overlaps',
		kind: 'query',
		description:
			"The files an intent's goal says it will touch (## Touches) and the intents in defined or working whose lists overlap them, with the paths and whether the goal names them (I-62). Read it before defining.",
		input: z.object({ intent: intentKey }),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			const row = await one(
				ctx.db.query<{ goal: string }>('SELECT goal FROM intent WHERE id = $1', [id])
			);
			return overlapsOf(ctx, id, row.goal);
		}
	}),

	// --- Todos (universal) ---------------------------------------------------
	defineOp({
		name: 'todo.add',
		kind: 'mutation',
		description: 'Add a todo to an intent (or to any entity by its id, given as about).',
		input: z.object({
			intent: intentKey.optional(),
			about: uuid.optional(),
			title: title(200)
		}),
		run: async (ctx, i) => {
			const owner = i.about ?? (i.intent !== undefined ? await intentId(ctx, i.intent) : null);
			if (!owner) throw new OpError(400, 'bad_input: intent or about is required');
			return fenced(ctx, await intentsAmong(ctx, [owner]), async (ctx) => {
				const id = crypto.randomUUID();
				await ctx.db.query('INSERT INTO todo (id, title, created_by) VALUES ($1, $2, $3)', [
					id,
					i.title,
					ctx.user.id
				]);
				const txid = await link(ctx, owner, 'todo', id);
				await recheckTodo(ctx, id);
				return { id, txid };
			});
		}
	}),
	defineOp({
		name: 'todo.update',
		kind: 'mutation',
		description:
			'Rename a todo or mark it done / not done. A todo no longer needed is closed with drop: the reason (I-144); it then counts as done and shows the reason. done: true clears a reason.',
		input: z.object({
			id: uuid,
			title: title(200).optional(),
			done: z.boolean().optional(),
			drop: title(200).optional()
		}),
		run: async (ctx, i) => {
			if (i.drop !== undefined && i.done !== undefined)
				throw new OpError(400, 'bad_input: give done or drop, not both');
			const done = i.drop !== undefined ? true : (i.done ?? null);
			return fenced(ctx, await todoOwners(ctx, i.id), async (ctx) => {
				const written = await one(
					ctx.db.query<Write>(
						`UPDATE todo SET title = coalesce($2, title), done = coalesce($3, done),
					   dropped = CASE WHEN $4::text IS NOT NULL THEN $4 WHEN $3 IS NOT NULL THEN NULL ELSE dropped END,
					   updated_at = now()
					 WHERE id = $1 RETURNING id, ${TXID}`,
						[i.id, i.title ?? null, done, i.drop ?? null]
					)
				);
				// I-166: the PR's judge check follows the open work as it changes.
				await recheckTodo(ctx, i.id);
				return written;
			});
		}
	}),
	defineOp({
		name: 'todo.remove',
		kind: 'mutation',
		description:
			"Delete a todo and every link to it. Refused (open_work) once its intent is past defined: close it with todo.update's drop and a reason instead (I-144).",
		input: z.object({ id: uuid }),
		run: async (ctx, { id }) => {
			return fenced(ctx, await todoOwners(ctx, id), async (ctx) => {
				const [built] = await ctx.db.query(
					`SELECT 1 FROM ref r JOIN intent i ON i.id = r.from_id
				 WHERE r.to_id = $1 AND r.rel = 'todo' AND ${STATE_NOT_IN('i.state', UNBUILT)}`,
					[id]
				);
				if (built) throw new OpError(400, 'open_work: drop the todo with a reason instead');
				// I-244: the links and the todo go together, or neither does.
				return tx(ctx, async (q) => {
					await q('DELETE FROM ref WHERE to_id = $1 OR from_id = $1', [id]);
					return one(q<Write>(`DELETE FROM todo WHERE id = $1 RETURNING id, ${TXID}`, [id]));
				});
			});
		}
	}),

	// --- Blobs and artifacts (universal) -------------------------------------
	defineOp({
		name: 'blob.put',
		kind: 'mutation',
		description:
			'Store bytes (base64, max 5 MB) by their BLAKE3 hash, computed here. Storing the same bytes again returns the same hash. Link it with artifact.add.',
		input: z.object({
			base64: z.string(),
			contentType: z.string().max(100).default('application/octet-stream')
		}),
		run: async (ctx, { base64, contentType }) => {
			const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
			return { hash: await storeBlob(ctx, bytes, contentType), size: bytes.length };
		}
	}),
	defineOp({
		name: 'blob.url',
		kind: 'query',
		description: 'A 60-second download link for a blob, by its BLAKE3 hash.',
		input: z.object({ hash: z.string().regex(/^[0-9a-f]{64}$/) }),
		run: async (ctx, { hash }) => {
			const row = await one(ctx.db.query('SELECT 1 FROM blob WHERE hash = $1', [hash]));
			return { url: await ctx.files.downloadUrl(`blobs/${hash}`, 60) };
		}
	}),
	defineOp({
		name: 'artifact.add',
		kind: 'mutation',
		description:
			"Add an artifact and link it to an intent (or to any entity, as about). An artifact is a file we store or a link elsewhere: kind paper, article, doc, issue, file, design, code, video, image, other; exactly one of url and blob_hash (from blob.put). Intents and gates are not artifacts: name them with ref.add rel about. Our repository's PRs, commits and branches are not artifacts either: they live on the intent (pr_number, branch) and the verdicts.",
		input: artifactIn.extend({ intent: intentKey.optional(), about: uuid.optional() }),
		run: async (ctx, { intent, about, ...r }) => {
			const owner = about ?? (intent !== undefined ? await intentId(ctx, intent) : null);
			return attach(ctx, owner, r);
		}
	}),
	defineOp({
		name: 'artifact.list',
		kind: 'query',
		outside: true,
		description:
			'All artifacts, newest first. q finds words in the title, note or URL.' + PAGING(500),
		input: z.object({ q: z.string().max(200).optional(), ...paged(500, 500) }),
		run: (ctx, { q, limit, cursor }) =>
			ctx.db.query(
				`SELECT id, kind, title, note, url, blob_hash, created_at FROM artifact
				 WHERE $1::text IS NULL
				    OR title || ' ' || note || ' ' || coalesce(url, '') ILIKE '%' || $1 || '%'
				 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
				[q ?? null, limit, offsetOf(cursor)]
			)
	}),

	// --- Links (universal) ---------------------------------------------------
	defineOp({
		name: 'ref.add',
		kind: 'mutation',
		description:
			'Link two existing entities: rel is todo, artifact, requires (intent -> gate) or about (trace -> anything).',
		input: z.object({
			from: uuid,
			rel: z.enum(['todo', 'artifact', 'requires', 'about']),
			to: uuid
		}),
		run: async (ctx, i) => {
			return fenced(ctx, await intentsAmong(ctx, [i.from]), async (ctx) => {
				return { id: i.to, txid: await link(ctx, i.from, i.rel, i.to) };
			});
		}
	}),
	defineOp({
		name: 'ref.remove',
		kind: 'mutation',
		description:
			"Remove a link between two entities. The entities themselves stay. A delivered intent's requires (merged, proposal, shipping, live) are what main measures, so they are refused (gate_pipeline): retire the gate on an intent instead (I-91).",
		input: z.object({
			from: uuid,
			rel: z.enum(['todo', 'artifact', 'requires', 'about']),
			to: uuid
		}),
		run: async (ctx, i) => {
			return fenced(ctx, await intentsAmong(ctx, [i.from]), async (ctx) => {
				if (i.rel === 'requires') await refuseDelivered(ctx, i.from);
				const row = await one(
					ctx.db.query<{ txid: string }>(
						`DELETE FROM ref WHERE from_id = $1 AND rel = $2 AND to_id = $3 RETURNING ${TXID}`,
						[i.from, i.rel, i.to]
					)
				);
				return { id: i.to, txid: row.txid };
			});
		}
	}),

	// --- Trace (universal, append-only) --------------------------------------
	defineOp({
		name: 'trace.append',
		kind: 'mutation',
		description:
			'Write one memory record at every checkpoint while working. Shape: kind (note, tried, rejected, tested, decided, learned, blocked, measured); title (one line, max 200: what happened or was decided); description (one line, max 280: why it matters); summary (Markdown, max 8000: context, what exactly happened or was measured, what it means next); outcome (ok, fail, open); artifacts (what it rests on that someone can open: links by url, files by blob hash; commits and PRs go in the text); about (the intent, plus any other intent, gate or entity it names, by id). Records are never edited.',
		input: z.object({
			intent: intentKey.optional(),
			about: z.array(uuid).max(20).optional(),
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
			return fenced(ctx, await intentsAmong(ctx, about), async (ctx) => {
				return appendTrace(ctx, { ...i, about });
			});
		}
	}),

	// --- Gates (universal) ---------------------------------------------------
	defineOp({
		name: 'gate.list',
		kind: 'query',
		description:
			'All gates: global ones apply to every intent; referenced ones only to the intents that require them. Read the global gates as working instructions. No measured values: for those, and for which ratchets are not at their target, read gate.library (ratchet: true).' +
			PAGING(100),
		input: z.object({ scope: z.enum(['global', 'referenced']).optional(), ...paged(100, 500) }),
		run: (ctx, { scope, limit, cursor }) =>
			ctx.db.query(
				`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, g.runner, g.spec, g.rule,
				        g.strength, g.scope, g.baseline, g.state, g.def_hash,
				        (SELECT count(*)::int FROM ref r WHERE r.to_id = g.id AND r.rel = 'requires') AS required_by
				 FROM gate g WHERE $1::text IS NULL OR g.scope = $1 ORDER BY g.scope DESC, g.seq LIMIT $2 OFFSET $3`,
				[scope ?? null, limit, offsetOf(cursor)]
			)
	}),
	defineOp({
		name: 'intent.require',
		kind: 'mutation',
		description: 'Make an intent require a gate (by gate id). Undo with ref.remove (rel requires).',
		input: z.object({ intent: intentKey, gate: uuid }),
		run: async (ctx, i) => {
			return editing(ctx, i.intent, async (ctx, id) => {
				const g = await one(ctx.db.query('SELECT 1 FROM gate WHERE id = $1', [i.gate]));
				return { id, txid: await link(ctx, id, 'requires', i.gate) };
			});
		}
	})
];
