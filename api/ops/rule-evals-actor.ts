// I-223: the rule evals run on live, the one place that holds avenMAIA's model key. A tick once a
// week, and on a deploy of a set or model never recorded, starts a run: every play of the fixed set
// (api/evals/rule-set.ts) is one effect through the outbox's evals adapter, one at a time, so the
// run stops as soon as it has spent its token budget. A finished run proposes the recording as a PR
// the App commits (test/evals/rule-scores.json on avenMAIA/rule-scores); a person merges it, and
// G-275 reads the committed file with no network.
import { RULE_SCORES_BRANCH } from '../forge-pr';
import * as z from 'zod';
import { defineActor, type Effect, registerActor, tickPayload } from '../actors';
import { config } from '../config';
import { plays, SCORES_PATH, score, SET, setKey } from '../evals';

type Run = { key: string; passed: Record<string, boolean>; tokens: number; cost: number };
type Data = {
	/** The set and model of the last recording proposed; a deploy of the same runs nothing. */
	recorded: string | null;
	/** The commit of the last tick: a tick with another one is a deploy. */
	commit: string | null;
	run: Run | null;
	/** The last finished or stopped run's spend, and the recording's PR. */
	last: { tokens: number; cost: number; pr: number | null } | null;
};

const PLAYS = plays(SET);
const next = (run: Run): Effect[] => {
	const p = PLAYS.find((q) => !(q.id in run.passed));
	return p ? [{ adapter: 'evals', write: { kind: 'play', play: p }, reply: 'played' }] : [];
};
const usd = (n: number) => `${n.toFixed(4)} USD`;

function proposal(run: Run) {
	const model = config.ai.model;
	const scores = score(SET, run.passed, model);
	const lines = Object.entries(scores.rules).map(
		([gate, s]) => `| ${gate} | ${s.with.toFixed(2)} | ${s.without.toFixed(2)} | ${s.runs} |`
	);
	const body = [
		`Live played the rule-eval set (version ${SET.version}) with ${model}: every task with and without its rule.`,
		'',
		'| Rule | With | Without | Runs |',
		'| --- | --- | --- | --- |',
		...lines,
		'',
		`Spent ${run.tokens} tokens, ${usd(run.cost)}. G-275 reads this recording once it is merged (I-223).`
	].join('\n');
	const write = {
		kind: 'pr' as const,
		branch: RULE_SCORES_BRANCH,
		title: `Rule-eval recording: set ${SET.version}, ${model}`,
		body,
		draft: false,
		files: [{ path: SCORES_PATH, content: JSON.stringify(scores, null, '\t') + '\n' }]
	};
	return { adapter: 'github' as const, write, reply: 'proposed' };
}

export const ruleEvalsActor = defineActor({
	kind: 'rule-evals',
	description:
		'Measures which guideline rules lift the model: weekly, and on a deploy of a set or model never recorded, it plays every eval task with and without its rule (one play at a time, within a token budget) and proposes the scores as a PR.',
	initial: 'idle',
	data: { recorded: null, commit: null, run: null, last: null } as Data,
	states: ['idle', 'running'],
	transitions: [
		['idle', 'running'],
		['running', 'idle']
	],
	messages: {
		tick: tickPayload,
		played: z.object({
			id: z.string(),
			passed: z.boolean(),
			tokens: z.number().min(0),
			cost: z.number().min(0)
		}),
		proposed: z.object({ number: z.number().int().positive() })
	},
	effects: ['evals', 'github'],
	tick: { every_s: config.evals.every_s, deploy: true },
	story: {
		summary:
			'Weekly, or when a new rule set or model is deployed, the model plays every eval task with and without its rule; Live scores the plays and proposes the scores as a PR for a person to merge.',
		lanes: ['Live', 'Model', 'GitHub', 'You'],
		steps: [
			{
				id: 'wake',
				lane: 'Live',
				title: 'A schedule starts the evals',
				detail: 'weekly, or a new set',
				when: { schedule: true },
				states: ['idle']
			},
			{
				id: 'play',
				lane: 'Model',
				title: 'The model plays a task',
				detail: 'with and without its rule',
				when: { event: 'tick' },
				states: ['running'],
				via: 'evals'
			},
			{
				id: 'score',
				lane: 'Live',
				title: 'Live scores the play',
				detail: 'within a token budget',
				when: { event: 'played' },
				states: ['running']
			},
			{
				id: 'propose',
				lane: 'GitHub',
				title: 'A PR proposes the scores',
				detail: 'the recording',
				when: { event: 'all played' },
				via: 'github'
			},
			{
				id: 'merge',
				lane: 'You',
				title: 'You merge the recording',
				detail: 'and the gate tightens',
				when: { person: 'merge' }
			}
		],
		loops: [{ from: 'score', to: 'play', label: 'next play' }]
	},
	handle: (s, m) => {
		const d = s.data;
		if (m.type === 'proposed')
			return {
				data: { ...d, last: d.last && { ...d.last, pr: m.payload.number } },
				say: `Proposed the rule-eval recording as PR #${m.payload.number}`
			};
		if (m.type === 'tick') {
			if (s.state === 'running') return {};
			const key = setKey(SET, config.ai.model);
			const commit = m.payload.commit;
			if (commit !== d.commit && key === d.recorded)
				return { data: { ...d, commit }, say: 'Deployed a set and model already recorded' };
			const run: Run = { key, passed: {}, tokens: 0, cost: 0 };
			return {
				state: 'running',
				data: { ...d, commit, run },
				effects: next(run),
				say: `Rule evals started: ${PLAYS.length} plays`
			};
		}
		const run = d.run;
		if (s.state !== 'running' || !run || m.payload.id in run.passed) return {};
		const now: Run = {
			...run,
			passed: { ...run.passed, [m.payload.id]: m.payload.passed },
			tokens: run.tokens + m.payload.tokens,
			cost: run.cost + m.payload.cost
		};
		const spend = { tokens: now.tokens, cost: now.cost, pr: null };
		if (now.tokens >= config.evals.tokensPerRun)
			return {
				state: 'idle',
				data: { ...d, run: null, last: spend },
				say: `Rule evals stopped: ${now.tokens} tokens spent, the budget is ${config.evals.tokensPerRun}`
			};
		const more = next(now);
		if (more.length) return { data: { ...d, run: now }, effects: more };
		return {
			state: 'idle',
			data: { ...d, run: null, recorded: now.key, last: spend },
			effects: [proposal(now)],
			say: `Rule evals done: ${PLAYS.length} plays, ${now.tokens} tokens, ${usd(now.cost)}`
		};
	}
});

registerActor(ruleEvalsActor);
