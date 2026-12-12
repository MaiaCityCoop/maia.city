// I-266: the pipeline actor (slice 6 of I-258). One instance (key main) heals the pipeline: every
// 10 minutes its tick asks for a survey through the github adapter (api/ops/pipeline-survey.ts: the
// branch heads, open PRs, runs and served commits, with the open PRs' facts read again, stalled work
// swept and the rulesets and provenance checked), and the survey's answer comes back as `survey`.
// The handler is pure: it plans with the one planner (api/reconcile.ts), each heal one effect, and
// says what it planned and which promotion it raises an alarm for, so the one trace keeps it.
import * as z from 'zod';
import { defineActor, type Effect, registerActor, tickPayload } from '../actors';
import { BRANCHES, requiredOn } from '../checks';
import { type Action, reconcile } from '../reconcile';

/** How long a branch or PR settles before a missing run counts; how long a run may hang. */
const GRACE_MS = 10 * 60_000;
const HUNG_MS = 45 * 60_000;
/** The checks each branch requires, by name: what an alarm says a promotion waits on. */
const REQUIRED = Object.fromEntries(BRANCHES.map((b) => [b, requiredOn(b).map((c) => c.name)]));

const sha = z.string().max(64);
const branch = z.object({
	name: z.enum(['main', 'next', 'live']),
	carried: sha.optional(),
	sha,
	at: z.number()
});
const pr = z.object({
	number: z.number().int().positive(),
	sha,
	at: z.number(),
	base: z.string().max(200).optional(),
	head: z.string().max(200).optional(),
	state: z.string().max(40).optional(),
	opened: z.number().optional(),
	passed: z.array(z.string().max(200)).optional()
});
const run = z.object({
	id: z.number(),
	workflow: z.enum(['ci', 'gates', 'deploy']),
	sha,
	status: z.enum(['completed', 'in_progress', 'queued', 'waiting', 'requested', 'pending']),
	conclusion: z.string().max(40).nullable(),
	created: z.number()
});
const served = z.object({ env: z.enum(['next', 'live']), commit: z.string().max(64).nullable() });

/** The survey's answer (I-262's reply shape: ok and effect beside what the survey read). */
export const surveyAnswer = z.object({
	ok: z.boolean(),
	effect: z.string(),
	signed: sha.optional(),
	now: z.number().default(0),
	branches: z.array(branch).default([]),
	prs: z.array(pr).default([]),
	runs: z.array(run).default([]),
	served: z.array(served).default([]),
	drift: z.number().int().default(0),
	unproven: z.number().int().default(0)
});

type Data = { heals: number; alarms: number };
type Alarm = Extract<Action, { do: 'alarm' }>;

/** An alarm in words: which promotion waits, how long, on what. */
const alarmText = (a: Alarm) =>
	`#${a.pr} into ${a.base} waits ${a.minutes} min${a.missing.length ? ` on ${a.missing.join(', ')}` : ''}`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const pipelineActor = defineActor({
	kind: 'pipeline',
	description:
		'Heals the pipeline (I-266): every 10 minutes it surveys GitHub and the environments, and starts, re-runs, cancels, redeploys, lands or drops what is missing, one heal each; a promotion that cannot merge is an alarm in its trace.',
	initial: 'watching',
	data: { heals: 0, alarms: 0 } as Data,
	states: ['watching'],
	transitions: [],
	messages: { tick: tickPayload, survey: surveyAnswer },
	effects: ['github'],
	tick: { every_s: 600 },
	story: {
		summary: 'Every 10 minutes Live surveys the pipeline on GitHub and sends one heal per problem.',
		lanes: ['Live', 'GitHub'],
		steps: [
			{
				id: 'tick',
				lane: 'Live',
				title: 'A schedule starts a survey',
				when: { schedule: true },
				states: ['watching']
			},
			{
				id: 'survey',
				lane: 'GitHub',
				title: 'GitHub answers with the pipeline',
				detail: 'branches, PRs and runs',
				when: { event: 'survey' },
				via: 'github'
			},
			{
				id: 'heal',
				lane: 'Live',
				title: 'Live promotes verified commits and repairs missed deliveries',
				detail: 'alarms in its say',
				when: { event: 'survey answer' },
				via: 'github'
			}
		],
		loops: [{ from: 'heal', to: 'tick', label: 'every 10 minutes' }]
	},
	handle: (_s, m) => {
		if (m.type === 'tick')
			return {
				effects: [{ adapter: 'github', write: { kind: 'survey' }, reply: 'survey' }],
				say: 'Surveys the pipeline'
			};
		const { now, branches, prs, runs, served: envs, drift, unproven } = m.payload;
		const actions = reconcile(
			{ now, branches, prs, runs, served: envs, signed: m.payload.signed },
			{ graceMs: GRACE_MS, hungMs: HUNG_MS, required: REQUIRED }
		);
		const alarms = actions.filter((a): a is Alarm => a.do === 'alarm');
		const effects: Effect[] = actions.flatMap((action) =>
			action.do === 'alarm'
				? []
				: [{ adapter: 'github' as const, write: { kind: 'heal' as const, action } }]
		);
		const words = [
			`Healing pass: ${plural(effects.length, 'heal')}`,
			alarms.length
				? `${plural(alarms.length, 'alarm')} (${alarms.map(alarmText).join('; ')})`
				: '',
			drift ? plural(drift, 'ruleset drift') : '',
			unproven ? `${unproven} unproven` : ''
		];
		return {
			data: { heals: effects.length, alarms: alarms.length },
			effects,
			say: words.filter(Boolean).join(', ')
		};
	}
});

registerActor(pipelineActor);
