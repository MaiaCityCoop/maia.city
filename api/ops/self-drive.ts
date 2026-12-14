// I-462: live drives a finished intent itself, from READY to its submission. nextStep
// (api/shared/review.ts) decides what comes next from the recorded facts; this file only does it:
// ask for the review every READY gets, hand findings back, ask a person after the last round, or
// submit. Every step is its own record, the start, the letter, the question or the submission, named
// after the READY it follows, so a second pass, a retry or two callers at once find it done.
import { config, isPglite } from '../config';
import { log } from '../log';
import { LIVE } from '../principal';
import { nextStep, ROUNDS, WAITING } from '../shared';
import { wake } from './advance';
import { noWorker } from './agents';
import { lockIntent } from './intent-edit';
import { post } from './letters';
import { putQuestion, STOP } from './questions';
import { OpError, type OpContext } from './registry';
import { redOf, standingOf, standings, type Standing } from './reviews';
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
		answers: ['Three more rounds', STOP],
		fact: 'rounds'
	});
}

/** Writes one start live makes for this READY. The outbox carries it out, in order and once. */
async function queueStart(t: OpContext, r: Standing, kind: 'start' | 'review', body: object) {
	// Asked for again: what came before it is over, whoever still holds its id.
	await t.db.query(
		`UPDATE forge_outbox SET error = 'withdrawn: replaced', sent_at = coalesce(sent_at, now())
		 WHERE kind = $1 AND body->>'of' = $2 AND coalesce(error, '') !~ '^(withdrawn|refused)'`,
		[kind, r.ready]
	);
	const missing = noWorker();
	await t.db.query(
		`INSERT INTO forge_outbox (key, kind, adapter, body, error, sent_at)
		 SELECT CASE $2 WHEN 'review' THEN 'review:' || ($3::jsonb->>'of') ELSE 'agent:' || $1 END || '#' || n, $2, 'agents',
		  jsonb_build_object('n', n) || $3::jsonb, $4, CASE WHEN $4 = '${WAITING}' THEN NULL ELSE now() END
		 FROM (SELECT count(*) + 1 AS n FROM forge_outbox WHERE body->>'intent' = $1
		  AND CASE $2 WHEN 'review' THEN kind = 'review' ELSE kind IN ('start', 'tell') END) c`,
		[
			r.intent_id,
			kind,
			JSON.stringify({ kind, intent: r.intent_id, agent: 'cloud-worker', of: r.ready, ...body }),
			missing ? `refused: ${missing}` : WAITING
		]
	);
}

/** A new builder for this round, on the same branch. */
async function queueRepair(t: OpContext, r: Standing) {
	await queueStart(t, r, 'start', {
		purpose: 'repair',
		by: 'live',
		note: r.marks.voided
			? `Given on after it was taken back. Check the branch ${r.branch} and say READY again: for the same commit when nothing is wrong with it, else for a repair on top of it.`
			: `Repair round ${r.round}: read review in intent.get first, then mend the branch ${r.branch}.`
	});
	await appendTrace(t, {
		about: [r.intent_id],
		kind: 'note',
		title: `Round ${r.round} goes back to a cloud worker`,
		description: (await redOf(t, r)) ?? nextStep(r, r).says,
		outcome: 'open'
	});
}

const queueReview = (t: OpContext, r: Standing) =>
	queueStart(t, r, 'review', { purpose: 'review', head: r.head });

const tell = (t: OpContext, r: Standing) =>
	post(
		t,
		r.intent_id,
		r.builder_session!,
		`${r.intent} at ${r.head} was sent back in round ${r.round}. intent.get has what to repair under review. Claim it, mend the same branch and say READY for the new commit.`,
		r.ready
	);

/** The step inside live's own records. Answers the intent when it is to be submitted now. */
const settle = (ctx: OpContext, id: string) =>
	transaction(ctx, async (t) => {
		await lockIntent(t, id);
		const r = await standingOf(t, id);
		const act = r && nextStep(r, r).act;
		if (!r || !act) return null;
		if (act === 'submit') return r;
		if (act === 'review') await queueReview(t, r);
		if (act === 'repair') await queueRepair(t, r);
		if (act === 'tell') await tell(t, r);
		if (act === 'ask') await askPerson(t, id);
		return null;
	});

/** The submission's own refusals, as a person reads them. */
const WHY: Record<string, string> = {
	open_work: 'a todo or an intent it needs is still open',
	policy_review_required:
		'a check it needs is not in force, or its own change to the checks does not fit',
	not_ready: 'it is not in work any more, or a question is open',
	unreviewed_head: 'GitHub does not show the reviewed commit as open',
	revision_pinned: 'another intent already uses its branch',
	pr_pending: 'a change to its pull request is still on its way to GitHub',
	not_admitted: 'an intent it needs is not verified yet',
	bad_branch: 'its branch is not a feature branch',
	needs_changed: 'what it needs changed just now',
	still_verifying: 'its verification is still running',
	new_head_required: 'this commit was already submitted under another approval'
};

async function submit(ctx: OpContext, r: Standing) {
	const { branch, pr_number: pr, head } = r;
	try {
		await submitReviewed(ctx, r.intent_id, { head }, { branch, pr, token: null });
		return true;
	} catch (e) {
		if (!(e instanceof OpError)) throw e;
		// The card says what the submission itself answered. The next pass tries again.
		const why = WHY[e.code.split(':')[0]!] ?? e.code;
		if (why !== r.refused)
			await appendTrace(ctx, {
				about: [r.intent_id],
				kind: 'note',
				title: `Live could not submit ${head.slice(0, 8)}: ${why}`,
				outcome: 'open',
				data: { fact: 'refused', of: r.ready, why }
			});
		return false;
	}
}

async function step(ctx: OpContext, id: string) {
	try {
		const r = await settle(ctx, id);
		return !!r && (await submit(ctx, r));
	} catch (error) {
		// Nothing is half done: the facts stay and the next pass looks again.
		log('warn', 'self_drive.step', { key: id, error });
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
	const due = (await standings(live)).filter((r) => nextStep(r, r).act);
	let submitted = 0;
	for (let n = 0; n < due.length; n += SIDE_BY_SIDE) {
		const batch = due.slice(n, n + SIDE_BY_SIDE).map((r) => step(live, r.intent_id));
		submitted += (await Promise.all(batch)).filter(Boolean).length;
	}
	if (submitted) await wake(live);
	return { moved: due.length, submitted };
}
