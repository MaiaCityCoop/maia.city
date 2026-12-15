// I-49, I-459: a question an agent puts to a person, and the person's answer. The text waits on the
// intent, and the record that asked says who, since when and which answers were suggested. An answer
// is a decision about the work. It signs nothing: changed checks and releases wait for the passkey.
import { agentName } from '../principal';
import * as z from 'zod';
import { isAgent } from '../access';
import { taskState, type Question } from '../shared';
import { CAN_ASK, REVISION_FROM } from './delivery';
import { intentId, intentKey, lockApproval } from './intent-edit';
import { post } from './letters';
import { defineOp, OpError, type OpContext } from './registry';
import { queueStart } from './starts';
import { SHORT_SESSION, taskOf } from './tasks';
import { appendTrace } from './trace';
import { transaction } from './tx';

/** Asks the question now open: by its data, or by its title where it was asked before there was any. */
const ASKS = (t: string) => `${t}.kind = 'blocked' AND (${t}.data->>'question' = i.needs_decision
 OR (${t}.data IS NULL AND ${t}.title = left('Needs a decision: ' || i.needs_decision, 200)))`;

/** The open question of each intent with the record that asked it. A note with the same title never
 * takes the place of the record live wrote. A live query: no clock, no view. */
export const QUESTIONS_SQL = `SELECT t.id, i.id AS intent_id, i.needs_decision AS question, t.at, t.agent,
 t.actor, ${SHORT_SESSION('t.session')} AS session, t.data->'answers' AS answers, t.data->>'recommended' AS recommended
 FROM intent i JOIN ref r ON r.to_id = i.id AND r.rel = 'about' JOIN trace t ON t.id = r.from_id
 WHERE i.needs_decision IS NOT NULL AND ${ASKS('t')}
  AND NOT EXISTS (SELECT 1 FROM ref n JOIN trace l ON l.id = n.from_id WHERE n.to_id = i.id
   AND n.rel = 'about' AND ${ASKS('l')} AND (l.data IS NOT NULL, l.seq) > (t.data IS NOT NULL, t.seq))`;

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

const plain = (s: string) =>
	` ${s
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()} `;

/**
 * Only a person answers. avenMAIA passes an answer on when the person wrote it to her in this very
 * turn: live holds that message, so it is checked and not taken on anyone's word.
 */
function assertPerson({ user }: OpContext, i: { decision: string; relay?: boolean }) {
	if (!isAgent(user)) return;
	if (user.words === undefined)
		throw new OpError(
			403,
			'person_only: a person answers this question on the board, not an agent'
		);
	if (!i.relay || !plain(user.words).includes(plain(i.decision)))
		throw new OpError(
			403,
			'person_only: pass on only the words the person wrote in this message, with relay: true. Otherwise they answer on the board'
		);
}

/** The answer to live's question about the rounds that ends it. */
export const STOP = 'Stop here';

type Put = { question: string; answers: string[]; recommended?: string | null; fact?: string };
/** Puts a question on the intent. The caller holds its row. fact: live asks it itself (I-462). */
export async function putQuestion(t: OpContext, id: string, q: Put) {
	await setQuestion(t, id, q.question);
	return appendTrace(t, {
		about: [id],
		kind: 'blocked',
		title: `Needs a decision: ${q.question}`,
		outcome: 'open',
		data: { recommended: null, ...q }
	});
}

type Answered = {
	session: string;
	to: string;
	question: string;
	decision: string;
	by: string;
};
/**
 * I-484: a cloud worker that asked and stopped makes no next call, so its letter reaches nobody. A new
 * worker goes on with the answer on the same branch. Only a task of the session that asked, and only
 * once it stopped: one waiting or under way already has its agent.
 */
async function goOn(t: OpContext, id: string, a: Answered) {
	const task = await taskOf(t, id);
	if (task?.kind !== 'start' || task.error || taskState(task) !== 'failed') return;
	const [asked] = await t.db.query(
		`SELECT 1 FROM forge_outbox WHERE id = $1
		 AND (body->>'session' = $2 OR coalesce(body->'sessions', '[]') ? $2)`,
		[task.id, a.session]
	);
	if (!asked) return;
	// "Start a cloud worker only on a person's word": the answer to its own question is that word.
	// Both are at most 280 characters, so the note carries them whole.
	await queueStart(t, id, a.to, 'start', {
		purpose: 'answer',
		by: a.by,
		note: `Go on where the last worker stopped, on its branch and pull request. It asked: "${a.question}" ${a.by} answered: "${a.decision}"`
	});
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
				return putQuestion(t, id, {
					question: i.question,
					answers,
					recommended: i.recommended ?? null
				});
			});
		}
	}),
	defineOp({
		name: 'intent.decide',
		kind: 'mutation',
		description:
			"A person's answer to the question an intent waits on (intent.ask): it is traced with their name, clears the question and reaches the session that asked with its next call. question is the id of the question being answered (asked.id in intent.get); without it, or once the question changed or was answered, the answer is refused. Agents do not answer. Only avenMAIA passes on (relay: true) what the person wrote to her in the same turn, and the trace names it as relayed. It is no signature: changed checks and releases wait for the passkey.",
		input: z.object({
			intent: intentKey,
			decision: z.string().trim().min(1).max(280),
			question: z.uuid().optional(),
			relay: z.boolean().optional()
		}),
		run: async (ctx, i) => {
			assertPerson(ctx, i);
			const id = await intentId(ctx, i.intent);
			return transaction(ctx, async (t) => {
				const [now] = await t.db.query<{ question: string | null }>(
					'SELECT needs_decision AS question FROM intent WHERE id = $1 FOR UPDATE',
					[id]
				);
				if (!now?.question) throw new OpError(400, 'answered: this question is no longer open');
				const asked = await questionOf(t, id);
				if (!i.question)
					throw new OpError(
						400,
						'which_question: say which question this answers, by the id intent.get gives under asked'
					);
				if (i.question !== asked?.id)
					throw new OpError(
						400,
						'changed: the question changed meanwhile. Read it and answer again'
					);
				const by = isAgent(t.user)
					? `${t.user.name}, relayed by ${agentName(t.user) ?? 'an agent'}`
					: t.user.name;
				const [asker] = await t.db.query<{ session: string | null; rounds: boolean }>(
					"SELECT session, coalesce(data->>'fact' = 'rounds', false) AS rounds FROM trace WHERE id = $1",
					[i.question]
				);
				const stops = asker?.rounds && i.decision === STOP;
				// The last word makes the review void. Not once its release is signed.
				if (stops) await lockApproval(t, id);
				await setQuestion(t, id, null);
				if (asker?.session) {
					await post(
						t,
						id,
						asker.session,
						`Answer to "${now.question}": ${i.decision} (${by}). It signs nothing.`
					);
					await goOn(t, id, {
						session: asker.session,
						to: i.question,
						question: now.question,
						decision: i.decision,
						by
					});
				}
				return appendTrace(t, {
					about: [id],
					kind: 'decided',
					title: `${isAgent(t.user) ? 'Decided (relayed)' : 'Decided'}: ${i.decision}`,
					description: `${by}, to: ${now.question}`,
					data: {
						// I-462: live's own question. Any answer but the last word opens more rounds.
						...(asker?.rounds && { fact: stops ? 'stop' : 'go' }),
						to: asked?.id ?? null,
						question: now.question,
						decision: i.decision,
						by
					}
				});
			});
		}
	})
];
