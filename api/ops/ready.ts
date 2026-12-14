// I-462: READY is a fact live accepts, not a sentence in a trace. The builder says it for one exact
// commit of its open pull request, with its answers to the shared questions. Live checks at once and
// says in words what is missing. An accepted READY ends the claim: from here live drives it.
import * as z from 'zod';
import { isAgent } from '../access';
import { HOLDABLE } from '../intent-lifecycle';
import { QUESTIONS, reviewText, ROUNDS, WAITING, type QuestionKey } from '../shared';
import { requireLiveDelivery } from './delivery';
import { heldBranch } from './gate-from-branch';
import { editing, holderOf, intentId, intentKey, lockIntent } from './intent-edit';
import { missingDefinition, moveIntent } from './intent-state';
import { post } from './letters';
import { openTodos } from './open-work';
import { readyChecks } from './ready-checks';
import { defineOp, OpError, type OpContext } from './registry';
import { coverOf, roundsOf, standingOf } from './reviews';
import { askPerson, drive } from './self-drive';
import { appendTrace } from './trace';
import { needSession } from './worker-sessions';

/** An answer in fewer characters than this says nothing that could be checked by trying. */
const ANSWER = 15;

function unanswered(answers: Record<string, string>) {
	const unknown = Object.keys(answers).filter((k) => !(k in QUESTIONS));
	if (unknown.length) throw new OpError(400, `bad_input: no such question: ${unknown.join(', ')}`);
	return (Object.keys(QUESTIONS) as QuestionKey[])
		.filter((k) => (answers[k] ?? '').trim().length < ANSWER)
		.map((k) => `an answer to ${k}: ${QUESTIONS[k]}`);
}

const notReady = (missing: string[]) => new OpError(400, `not_ready: ${missing.join('; ')}`);

/** What live can see without asking GitHub. */
async function unfinished(ctx: OpContext, id: string, answers: Record<string, string>) {
	const [definition, todos] = await Promise.all([missingDefinition(ctx, id), openTodos(ctx, id)]);
	return [
		...definition.map((m) => `the definition has no ${m}`),
		...todos.map((t) => `open todo: ${t.title}`),
		...unanswered(answers)
	];
}

type Said = {
	head: string;
	what: string;
	answers: Record<string, string>;
	pr: number;
	files: number;
};

/** Why this head cannot be said READY again, or null. */
async function said(t: OpContext, id: string, head: string) {
	const [revision] = await t.db.query<{ head: string; state: string }>(
		"SELECT head, state FROM delivery.change WHERE intent = $1 AND state IN ('ready', 'checking', 'verified')",
		[id]
	);
	if (revision)
		throw new OpError(400, `submitted: ${revision.head.slice(0, 8)} is already with live`);
	const now = await standingOf(t, id);
	if (now?.head !== head) return null;
	if (now.verdict?.result === 'findings' || now.revision_head === head)
		throw new OpError(
			400,
			'sent_back: this commit was sent back. Repair it and say READY for a new one'
		);
	return now;
}

/** Records it and ends the claim, or asks a person once the rounds are used up. */
async function accept(t: OpContext, id: string, s: Said) {
	await lockIntent(t, id);
	const before = await said(t, id, s.head);
	if (before) return 'same' as const;
	const rounds = await roundsOf(t, id);
	if (rounds.stopped) return 'stopped' as const;
	if (rounds.over) {
		await askPerson(t, id);
		return 'over' as const;
	}
	const [{ state }] = await t.db.query<{ state: string }>(
		'SELECT state FROM intent WHERE id = $1',
		[id]
	);
	if (!HOLDABLE.includes(state)) throw new OpError(400, `not_ready: the intent is ${state}`);
	if (state !== 'working') await moveIntent(t, id, state, 'working', 'READY for review');
	// A review nobody began of an older commit is not worth a start any more.
	await t.db.query(
		`UPDATE forge_outbox SET error = 'withdrawn: a newer READY', sent_at = now()
		 WHERE kind = 'review' AND body->>'intent' = $1 AND error = '${WAITING}'`,
		[id]
	);
	const earlier = await standingOf(t, id);
	await appendTrace(t, {
		about: [id],
		kind: 'tested',
		title: `READY ${s.head} ${s.what}`,
		summary: Object.entries(s.answers)
			.map(([k, a]) => `**${k}**: ${a}`)
			.join('\n\n'),
		data: {
			fact: 'ready',
			head: s.head,
			pr: s.pr,
			files: s.files,
			round: rounds.used + 1,
			// A session is read from the record itself. Its whole id never stands where anyone reads it.
			...(t.user.session ? {} : { by: holderOf(t) }),
			answers: s.answers
		}
	});
	await t.db.query(
		'UPDATE claim SET holder = NULL, expires_at = now() WHERE intent_id = $1 AND holder = $2',
		[id, holderOf(t)]
	);
	// Live starts no reviewer without a delegation. Whoever reviewed before is asked again.
	if (earlier?.reviewer_session && !(await coverOf(t, id)))
		await post(
			t,
			id,
			earlier.reviewer_session,
			`${earlier.intent} is READY again at ${s.head}. Review your findings and the change with intent.review.`
		);
	return 'new' as const;
}

const REFUSED = {
	stopped: 'stopped: a person stopped this intent. Only a new delegation starts it again',
	over: `rounds_used: ${ROUNDS} reviews found something. A person decides on the board how it goes on`
};

export const readyOps = [
	defineOp({
		name: 'intent.ready',
		kind: 'mutation',
		description:
			'Say that the intent you hold is finished, for the exact head of its open pull request. answers holds your answer to each shared question (cloud/worker.md, "The questions"): bypass, broken, lost, locked, pinned, people, languages; say why when one does not apply. Live checks the definition, todos, the pull request, the verified base and the files the tool on main holds, and refuses with everything that is missing. Accepted, it ends your claim, gets one independent review and is submitted by live itself. The answer says where it stands and what it waits for.',
		input: z.object({
			intent: intentKey,
			head: z.string().regex(/^[0-9a-f]{40}$/),
			what: z.string().trim().min(1).max(140),
			answers: z.record(z.string().max(40), z.string().max(1000)).default({})
		}),
		run: async (ctx, i) => {
			requireLiveDelivery();
			if (isAgent(ctx.user)) needSession(ctx);
			const id = await intentId(ctx, i.intent);
			const { branch, pr } = await heldBranch(ctx, id);
			const missing = await unfinished(ctx, id, i.answers);
			if (!pr) throw notReady([...missing, 'an open pull request (intent.pr)']);
			const checks = await readyChecks(ctx, { pr, branch, head: i.head });
			missing.push(...checks.missing);
			if (missing.length) throw notReady(missing);
			const done = await editing(ctx, id, async (t) => {
				const now = await heldBranch(t, id);
				if (now.branch !== branch || now.pr !== pr)
					throw new OpError(400, 'conflict: its branch or pull request changed. Say READY again');
				return accept(t, id, { ...i, pr, files: checks.files });
			});
			if (done === 'stopped' || done === 'over') throw new OpError(400, REFUSED[done]);
			await drive(ctx, id);
			const r = (await standingOf(ctx, id))!;
			return { id: r.ready, head: r.head, round: r.round, says: reviewText(r, r) };
		}
	})
];
