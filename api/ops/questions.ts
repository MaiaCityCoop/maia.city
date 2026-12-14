// I-49, I-459: a question an agent puts to a person, and the person's answer. The text waits on the
// intent, and the record that asked says who, since when and which answers were suggested. An answer
// is a decision about the work. It signs nothing: changed checks and releases wait for the passkey.
import * as z from 'zod';
import { isAgent } from '../access';
import type { Question } from '../shared';
import { refuseWorker } from './delegate';
import { CAN_ASK, REVISION_FROM } from './delivery';
import { intentId, intentKey } from './intent-edit';
import { post } from './letters';
import { defineOp, OpError, type OpContext } from './registry';
import { appendTrace } from './trace';
import { transaction } from './tx';

/** The open question of each intent with the record that asked it. A live query: no clock, no view. */
export const QUESTIONS_SQL = `SELECT t.id, i.id AS intent_id, i.needs_decision AS question, t.at, t.agent,
 t.actor, t.session, t.data->'answers' AS answers, t.data->>'recommended' AS recommended
 FROM intent i JOIN ref r ON r.to_id = i.id AND r.rel = 'about' JOIN trace t ON t.id = r.from_id
 WHERE i.needs_decision IS NOT NULL AND t.kind = 'blocked' AND t.data->>'question' = i.needs_decision
  AND NOT EXISTS (SELECT 1 FROM ref n JOIN trace l ON l.id = n.from_id WHERE n.to_id = i.id
   AND n.rel = 'about' AND l.kind = 'blocked' AND l.data->>'question' = i.needs_decision AND l.seq > t.seq)
 ORDER BY t.seq`;

export const questionOf = async (ctx: OpContext, id: string): Promise<Question | null> =>
	(
		await ctx.db.query<Question>(
			`SELECT * FROM (${QUESTIONS_SQL}) q WHERE q.intent_id = $1::uuid`,
			[id]
		)
	)[0] ?? null;

const setQuestion = (t: OpContext, id: string, question: string | null) =>
	t.db.query('UPDATE intent SET needs_decision = $2, updated_at = now() WHERE id = $1', [
		id,
		question
	]);

/** Only a person answers. An agent may carry their words, named as such, never its own question. */
async function assertPerson(t: OpContext, relay: boolean, asked: Question | null) {
	if (!isAgent(t.user)) return;
	await refuseWorker(t, 'answers a question');
	if (!relay)
		throw new OpError(
			403,
			"person_only: a person answers this on the board. relay: true passes on a person's own words and is recorded as that"
		);
	if (asked?.session && asked.session === t.user.session)
		throw new OpError(403, 'person_only: you asked this question, so you cannot answer it');
}

export const questionOps = [
	defineOp({
		name: 'intent.ask',
		kind: 'mutation',
		description:
			'Put a question to a person (for example loosening an approved gate). Give up to four short answers when you can, and recommended: the one you would take. The board shows it with one button per answer. It returns at once: go on with what does not depend on it, or stop; the answer comes under board with your next call after it is given. An answer is a decision, never a signature. The intent stays out of the queue until intent.decide answers it.',
		input: z.object({
			intent: intentKey,
			question: z.string().trim().min(1).max(280),
			answers: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
			recommended: z.string().trim().min(1).max(60).optional()
		}),
		run: async (ctx, i) => {
			const answers = [...new Set(i.answers ?? [])];
			if (i.recommended && !answers.includes(i.recommended))
				throw new OpError(400, 'bad_input: recommended is one of answers');
			const id = await intentId(ctx, i.intent);
			return transaction(ctx, async (t) => {
				// Lock both completion paths, then read a fresh snapshot after any concurrent observation.
				await t.db.query('SELECT id FROM intent WHERE id=$1 FOR UPDATE', [id]);
				await t.db.query('SELECT singleton FROM delivery.stream FOR SHARE');
				const [open] = await t.db.query(`SELECT 1 ${REVISION_FROM} WHERE i.id=$1 AND ${CAN_ASK}`, [
					id
				]);
				if (!open) throw new OpError(400, 'intent_completed');
				await setQuestion(t, id, i.question);
				return appendTrace(t, {
					about: [id],
					kind: 'blocked',
					title: `Needs a decision: ${i.question}`,
					outcome: 'open',
					data: { question: i.question, answers, recommended: i.recommended ?? null }
				});
			});
		}
	}),
	defineOp({
		name: 'intent.decide',
		kind: 'mutation',
		description:
			"A person's answer to the question an intent waits on (intent.ask): it is traced with their name, clears the question and reaches the session that asked with its next call. question is the id of the question being answered; an answer to a changed or answered question is refused. Agents do not answer: relay: true only passes on what a person said, and the trace names it as relayed. It is no signature: changed checks and releases wait for the passkey.",
		input: z.object({
			intent: intentKey,
			decision: z.string().trim().min(1).max(280),
			question: z.uuid().optional(),
			relay: z.boolean().optional()
		}),
		run: async (ctx, i) => {
			const id = await intentId(ctx, i.intent);
			return transaction(ctx, async (t) => {
				const [now] = await t.db.query<{ question: string | null }>(
					'SELECT needs_decision AS question FROM intent WHERE id = $1 FOR UPDATE',
					[id]
				);
				const asked = await questionOf(t, id);
				await assertPerson(t, !!i.relay, asked);
				if (!now?.question) throw new OpError(400, 'answered: this question is no longer open');
				if (i.question && i.question !== asked?.id)
					throw new OpError(
						400,
						'changed: the question changed meanwhile. Read it and answer again'
					);
				await setQuestion(t, id, null);
				const by = isAgent(t.user)
					? `${t.user.name}, relayed by ${t.user.client ?? 'an agent'}`
					: t.user.name;
				if (asked?.session)
					await post(
						t,
						id,
						asked.session,
						`Answer to "${now.question}": ${i.decision} (${by}). It signs nothing.`
					);
				return appendTrace(t, {
					about: [id],
					kind: 'decided',
					title: `${isAgent(t.user) ? 'Decided (relayed)' : 'Decided'}: ${i.decision}`,
					description: `${by}, to: ${now.question}`,
					data: { to: asked?.id ?? null, question: now.question, decision: i.decision, by }
				});
			});
		}
	}),
	defineOp({
		name: 'intent.live_questions',
		kind: 'query',
		description:
			'A live subscription to the open questions and their suggested answers, for the board.',
		input: z.object({}),
		run: (ctx) => ctx.live.expose({ sql: QUESTIONS_SQL, params: [] })
	})
];
