// I-462: READY is a fact live accepts, not a sentence in a trace. The builder says it for one exact
// commit of its open pull request, with its answers to the shared questions. Live checks at once and
// says in words what is missing. An accepted READY ends the claim: from here live drives it.
import * as z from 'zod';
import { HOLDABLE } from '../intent-lifecycle';
import { nextStep, QUESTIONS, ROUNDS, roundsUsed, WAITING, type QuestionKey } from '../shared';
import { requireLiveDelivery } from './delivery';
import { heldBranch } from './gate-from-branch';
import { editing, holderOf, intentId, intentKey, lockIntent } from './intent-edit';
import { missingDefinition, moveIntent } from './intent-state';
import { openTodos } from './open-work';
import { readyChecks } from './ready-checks';
import { defineOp, OpError, type OpContext } from './registry';
import { standingOf } from './reviews';
import { askPerson, drive } from './self-drive';
import { mustContain } from './submission';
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
	/** The commit of this intent live verified before, which the head contains. */
	follows: string | null;
};

/** Whether a commit descends from another, by its newest three hundred ancestors. */
const contains = async (ctx: OpContext, head: string, earlier: string) =>
	head === earlier ||
	(
		await ctx.ports.forge!.history(head, 3).catch(() => {
			throw new OpError(
				400,
				'not_read: GitHub did not answer. Nothing was recorded, say READY again'
			);
		})
	).includes(earlier);

/** Why this head cannot be said READY again, or null. */
async function said(t: OpContext, id: string, { head, follows }: Said) {
	const [revision] = await t.db.query<{ head: string; state: string; signed: boolean }>(
		`SELECT c.head, c.state, EXISTS (SELECT 1 FROM delivery.board b JOIN delivery.release r ON r.snapshot >= b.verified_snapshot
		  WHERE b.id = c.id AND r.receipt IS NOT NULL) AS signed
		 FROM delivery.change c WHERE c.intent = $1 AND c.state IN ('ready', 'checking', 'verified')`,
		[id]
	);
	const now = await standingOf(t, id);
	const same = now?.head === head;
	if (revision?.head === head && !(same && (now.marks.voided || !now.marks.submitted)))
		throw new OpError(400, `submitted: ${head.slice(0, 8)} is already with live`);
	if (revision && revision.head !== head && revision.signed)
		throw new OpError(
			400,
			'signed: its commit is being installed. What is missing is a new intent'
		);
	// Read without the lock before. Another commit may have been verified meanwhile.
	if (head !== follows && (await mustContain(t, id)) !== follows)
		throw new OpError(400, 'conflict: live verified another commit meanwhile. Say READY again');
	if (!same) return null;
	const findings = now.verdict?.result === 'findings';
	if (!revision && (findings || now.revision_head === head))
		throw new OpError(
			400,
			'sent_back: this commit was sent back. Repair it and say READY for a new one'
		);
	return now.marks.voided || findings ? null : now;
}

/** Records it and ends the claim, or asks a person once the rounds are used up. */
async function accept(t: OpContext, id: string, s: Said) {
	await lockIntent(t, id);
	const before = await said(t, id, s);
	if (before) return 'same' as const;
	const earlier = await standingOf(t, id);
	if (earlier?.hold) return 'held' as const;
	const used = earlier ? roundsUsed(earlier) : 0;
	if (used >= ROUNDS) {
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
			round: used + 1,
			// A session is read from the record itself. Its whole id never stands where anyone reads it.
			...(t.user.session ? {} : { by: holderOf(t) }),
			answers: s.answers
		}
	});
	await t.db.query(
		'UPDATE claim SET holder = NULL, expires_at = now() WHERE intent_id = $1 AND holder = $2',
		[id, holderOf(t)]
	);
	return 'new' as const;
}

const REFUSED = {
	held: 'taken_back: a person took this intent back or stopped it. Only a person gives it on, with one tap on its card',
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
			needSession(ctx);
			const id = await intentId(ctx, i.intent);
			const { branch, pr } = await heldBranch(ctx, id);
			const missing = await unfinished(ctx, id, i.answers);
			if (!pr) throw notReady([...missing, 'an open pull request (intent.pr)']);
			missing.push(...(await readyChecks(ctx, { pr, branch, head: i.head })));
			const follows = await mustContain(ctx, id);
			if (follows && !(await contains(ctx, i.head, follows)))
				missing.push(
					`not_after: live already verified ${follows.slice(0, 8)} of this intent, and it cannot be taken out: build on top of it`
				);
			if (missing.length) throw notReady(missing);
			const done = await editing(ctx, id, async (t) => {
				const now = await heldBranch(t, id);
				if (now.branch !== branch || now.pr !== pr)
					throw new OpError(400, 'conflict: its branch or pull request changed. Say READY again');
				return accept(t, id, { ...i, pr, follows });
			});
			if (done === 'held' || done === 'over') throw new OpError(400, REFUSED[done]);
			await drive(ctx, id);
			const r = (await standingOf(ctx, id))!;
			return { id: r.ready, head: r.head, round: r.round, says: nextStep(r, r).says };
		}
	})
];
