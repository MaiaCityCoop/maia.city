// I-462: live drives a finished intent itself, from READY to its submission. Each pass reads the
// recorded facts and takes the one step that follows: ask for the review, hand findings back, ask a
// person after the last round, or submit. The person's delegation covers the review and the repair
// rounds. Every step is its own record, the start, the letter, the question or the submission, named
// after the READY it follows, so a second pass, a retry or two callers at once find it done. Nothing
// else is stored: where an intent stands is always read from these records. Without a delegation live starts nobody.
import { config, isPglite } from '../config';
import { log } from '../log';
import { LIVE } from '../principal';
import { reviewStep, reviewWaits, ROUNDS, WAITING } from '../shared';
import { wake } from './advance';
import { waitsForDelivery } from './delivery-time';
import { lockIntent } from './intent-edit';
import { post } from './letters';
import { putQuestion } from './questions';
import { OpError, type OpContext } from './registry';
import {
	coverOf,
	GO_ON,
	redOf,
	roundsOf,
	standingOf,
	standings,
	STOP,
	type Standing
} from './reviews';
import { carryOut } from './starts';
import { submitReviewed } from './submission';
import { appendTrace } from './trace';
import { transaction } from './tx';

/** Live acts under its own name, never under the name of whoever's call it followed. */
const asLive = (ctx: OpContext): OpContext => ({ ...ctx, user: LIVE });

/** One question to a person, once. Any answer but the last word opens three more rounds. */
export async function askPerson(t: OpContext, id: string) {
	const [row] = await t.db.query<{ name: string; open: string | null }>(
		"SELECT 'I-' || seq AS name, needs_decision AS open FROM intent WHERE id = $1",
		[id]
	);
	if (!row || row.open) return null;
	return putQuestion(t, id, {
		question: `${row.name} was reviewed ${ROUNDS} times and still needs repair. How does it go on?`,
		answers: [GO_ON, STOP],
		fact: 'rounds'
	});
}

/** A new builder for this round, under the delegation that is there. One row for one sent-back head. */
export async function queueRepair(t: OpContext, r: Standing, by: string) {
	await t.db.query(
		`INSERT INTO forge_outbox (key, kind, adapter, body, error)
		 SELECT 'agent:' || $1 || '#' || n, 'start', 'agents', jsonb_build_object('n', n) || $2::jsonb, '${WAITING}'
		 FROM (SELECT count(*) + 1 AS n FROM forge_outbox WHERE kind IN ('start', 'tell') AND body->>'intent' = $1) c`,
		[
			r.intent_id,
			JSON.stringify({
				kind: 'start',
				intent: r.intent_id,
				agent: 'cloud-worker',
				purpose: 'repair',
				of: r.ready,
				by,
				note: `Repair round ${r.round}: read review in intent.get first, then mend the branch ${r.branch}.`
			})
		]
	);
	return appendTrace(t, {
		about: [r.intent_id],
		kind: 'note',
		title: `Round ${r.round} goes back to a cloud worker`,
		description: (await redOf(t, r)) ?? 'The review asked for changes.',
		outcome: 'open'
	});
}

/** A session that live started has ended with READY. Only one that still runs reads a letter. */
const ended = async (t: OpContext, session: string | null) =>
	!session ||
	(
		await t.db.query(
			`SELECT 1 FROM forge_outbox WHERE kind = 'start'
			 AND (body->>'session' = $1 OR coalesce(body->'sessions', '[]') ? $1) LIMIT 1`,
			[session]
		)
	).length > 0;

/** Findings go to whoever can act on them. Its record is the start or the letter itself. */
async function handBack(t: OpContext, r: Standing) {
	const rounds = await roundsOf(t, r.intent_id);
	if (rounds.stopped) return;
	if (rounds.over) {
		await askPerson(t, r.intent_id);
		return;
	}
	if (await ended(t, r.builder_session)) {
		if (await coverOf(t, r.intent_id)) await queueRepair(t, r, 'live, under its delegation');
		return;
	}
	await post(
		t,
		r.intent_id,
		r.builder_session!,
		`${r.intent} at ${r.head} was sent back in round ${r.round}. intent.get has what to repair under review. Claim it, mend the same branch and say READY for the new commit.`,
		r.ready
	);
}

/** The one start a READY brings. Its key is the READY, so there is never a second. */
async function queueReview(t: OpContext, r: Standing) {
	if (!(await coverOf(t, r.intent_id))) return;
	await t.db.query(
		`INSERT INTO forge_outbox (key, kind, adapter, body, error)
		 SELECT 'review:' || s.id, 'review', 'agents', jsonb_build_object('kind', 'review', 'intent', $2::text,
		  'agent', 'cloud-worker', 'purpose', 'review', 'ready', s.id, 'head', $3::text, 'files', s.data->'files'), '${WAITING}'
		 FROM trace s WHERE s.id = $1`,
		[r.ready, r.intent_id, r.head]
	);
}

/** Whether the recorded facts ask for a step now. */
function due(r: Standing) {
	const step = reviewStep(r, r);
	if (step === 'changes') return !r.back && !r.question;
	if (step === 'review') return !r.reviewer;
	return step === 'approved' && !reviewWaits(r, r).length;
}

/** The step inside live's own records. Answers the intent when it may be submitted now. */
const settle = (ctx: OpContext, id: string) =>
	transaction(ctx, async (t) => {
		await lockIntent(t, id);
		const r = await standingOf(t, id);
		if (!r || !due(r)) return null;
		const step = reviewStep(r, r);
		if (step === 'changes') await handBack(t, r);
		else if (step === 'review') await queueReview(t, r);
		else return r;
		return null;
	});

async function submit(ctx: OpContext, r: Standing) {
	if (await waitsForDelivery(ctx, r)) return false;
	const { branch, pr_number: pr, head } = r;
	await submitReviewed(ctx, r.intent_id, { head }, { branch, pr, token: null });
	return true;
}

async function step(ctx: OpContext, id: string) {
	try {
		const r = await settle(ctx, id);
		return !!r && (await submit(ctx, r));
	} catch (error) {
		// Nothing is half done: the facts stay, the card says what they wait for, the next pass looks again.
		log(error instanceof OpError ? 'info' : 'warn', 'self_drive.step', { key: id, error });
		return false;
	}
}

const mayDrive = () => config.github.acceptSnapshots || isPglite();

/** The next step of one intent, now. The caller's own change is committed. */
export async function drive(ctx: OpContext, id: string) {
	if (!mayDrive()) return;
	const live = asLive(ctx);
	if (await step(live, id)) await wake(live);
	await carryOut(live, 5000);
}

/** How many intents one pass moves side by side. Each locks only itself. */
const SIDE_BY_SIDE = 8;

/** The next step of every finished intent. Submissions go out together and are verified together. */
export async function driveAll(ctx: OpContext) {
	if (!mayDrive()) return { moved: 0, submitted: 0 };
	const live = asLive(ctx);
	// GitHub is only asked about a pull request its webhook last reported open at this commit.
	const ready = (await standings(live)).filter(
		(r) => due(r) && (reviewStep(r, r) !== 'approved' || (r.pr_open && r.head_sha === r.head))
	);
	let submitted = 0;
	for (let n = 0; n < ready.length; n += SIDE_BY_SIDE) {
		const batch = ready.slice(n, n + SIDE_BY_SIDE).map((r) => step(live, r.intent_id));
		submitted += (await Promise.all(batch)).filter(Boolean).length;
	}
	if (submitted) await wake(live);
	return { moved: ready.length, submitted };
}
