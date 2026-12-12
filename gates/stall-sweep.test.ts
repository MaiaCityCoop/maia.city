// G (I-259, I-285) Live sweeps stalled PRs itself, and wakes their workers by firing the task.
// 2026-12-10: needs-fixing.yml's 15-minute schedule ran once between 05:54 and 08:36 UTC (GitHub
// drops scheduled runs), and PR #577 turned DIRTY when #575 merged; only its still-running worker
// noticed. Then (I-285) a label woke the worker through the task's own GitHub trigger, past live's
// budget and trace. Now live decides, from its own PR facts (pr_facts) and claims, and starts:
//   - by event: a delivery that says main moved (a push to main, main's check suite) reads every open
//     intent PR again, and one that now conflicts wakes its worker at once; a failed check suite or
//     run of a PR wakes it at once;
//   - by schedule: the pipeline actor's survey (I-266) sweeps every open intent PR, and fires the worker again for
//     a delegation whose PR never opened, at most once per 20 minutes;
//   - a wake is a fire of the task through the outbox (the claudeTasks adapter and its budget) naming
//     the intent, its PR and why, and a trace record on the intent; no label is written;
//   - a held claim, a PR waiting on a person (needs-person) or one woken within the hour is left
//     alone; without the task's token nothing is fired;
//   - needs() is one rule, in api/stall.ts.
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { PrFacts } from '../api/shared';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const SECRET = 'test-stall-sweep-secret';
const read = (f: string) => readFileSync(f, 'utf8');
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };

const HOUR = 60 * 60_000;
const clean = (more: Partial<PrFacts> = {}): PrFacts => ({
	conflict: false,
	review: false,
	queued: false,
	checks: [{ name: 'ci', state: 'passed' }],
	draft: false,
	labels: [],
	pushed_at: new Date().toISOString(),
	changes_requested: false,
	...more
});
/** What GitHub says of each PR now. */
const github = new Map<number, PrFacts>();
const fired: string[] = [];
let refuse = false;
/** The PRs the fires since the last reset woke, in order. */
const woken = () =>
	fired.flatMap((t) => (/^Wake intent .*: PR #(\d+) /.exec(t) ? [Number(RegExp.$1)] : []));

/** Every open PR as GitHub holds it, read just now (so the pass plans nothing for it). */
const openPrs = () =>
	[...github].map(([number, facts]) => ({
		number,
		sha: 'f'.repeat(40),
		at: Date.now(),
		facts: facts as never
	}));
const { forge } = recordingForge({
	pulls: async (numbers) =>
		Object.fromEntries(numbers.filter((n) => github.has(n)).map((n) => [n, github.get(n)!])),
	// I-319: the pass reads every open PR with its snapshot and stores them in pr_facts.
	pipelineFacts: async () => ({ branches: [], prs: openPrs(), runs: [] }),
	openPulls: async () => openPrs(),
	heal: async () => {},
	dispatch: async () => {
		throw new Error('no dispatch starts a worker');
	}
});
const { run, sql, ctx } = useLocal('stall-sweep', {
	forge,
	env: { MAIA_GITHUB_WEBHOOK_SECRET: SECRET }
});

let n = 0;
const deliver = async (event: string, payload: object) => {
	const { createHmac } = await import('node:crypto');
	const body = JSON.stringify(payload);
	return app.request('/webhooks/github', {
		method: 'POST',
		headers: {
			'x-github-event': event,
			'x-github-delivery': `stall-${++n}`,
			'x-hub-signature-256': `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`
		},
		body
	});
};

/** An open intent linked to this PR; held: a session holds its claim. */
async function intentWithPr(pr: number, held = false) {
	const { id } = await run('intent.create', { title: `Has PR ${pr}` });
	await run('intent.update', { intent: id, pr_number: pr });
	if (held) await run('intent.claim', { intent: id });
	return id as string;
}

beforeAll(async () => {
	app = (await import('../api/index')).app as never;
	(await import('../api/cloud-worker')).setFire(async (text) => {
		fired.push(text);
		if (refuse) throw new Error('claude /fire: 429');
	});
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
	(await import('../api/cloud-worker')).setFire(null);
});
/** I-266: the pipeline actor's survey, the schedule's sweep (every 10 minutes on live). */
async function pass(): Promise<{ swept: { woken: string[]; refired: unknown[] } }> {
	const { survey } = await import('../api/ops/pipeline-survey');
	return survey(ctx) as never;
}
beforeEach(() => {
	fired.length = 0;
	refuse = false;
});

test('a push to main that makes a PR conflict wakes its worker at once, without a schedule', async () => {
	const a = await intentWithPr(901);
	await intentWithPr(902, true);
	github.set(901, clean());
	github.set(902, clean());
	await deliver('pull_request', {
		action: 'opened',
		pull_request: { number: 901, head: { sha: 'h901', ref: 'feat/a' } }
	});
	expect(woken()).toEqual([]);
	// #575 merges: both PRs now conflict with main. Only the one nobody holds is woken.
	github.set(901, clean({ conflict: true }));
	github.set(902, clean({ conflict: true }));
	await deliver('push', { ref: 'refs/heads/main', after: 'm2' });
	expect(woken()).toEqual([901]);
	expect(fired[0]).toMatch(
		/^Wake intent I-\d+ \([0-9a-f-]{36}\): PR #901 needs its worker: it conflicts with main\.$/
	);
	fired.length = 0;
	// main's own check suite says main moved too; woken within the hour, #901 is left alone.
	await deliver('check_suite', {
		action: 'completed',
		check_suite: { head_sha: 'm2', head_branch: 'main', conclusion: 'success', pull_requests: [] }
	});
	expect(woken()).toEqual([]);
	const [w] = await sql(
		`SELECT kind, adapter, sent_at IS NOT NULL AS sent FROM forge_outbox WHERE key = 'fire:' || $1`,
		[a]
	);
	expect(w).toEqual({ kind: 'fire', adapter: 'claudeTasks', sent: true });
	const { trace } = await run('intent.get', { intent: a });
	expect(trace.map((t: { title: string }) => t.title)).toContain(
		'Cloud worker woken for ' +
			(await run('intent.get', { intent: a })).name +
			': PR #901, it conflicts with main'
	);
	expect(await sql(`SELECT 1 FROM forge_outbox WHERE kind = 'label'`)).toEqual([]);
});

test("a PR's failed check suite wakes its worker at once; a person's PR and an unlinked one are left alone", async () => {
	await intentWithPr(911);
	await intentWithPr(912);
	github.set(911, clean({ checks: [{ name: 'gates / gates', state: 'failed' }] }));
	github.set(912, clean({ checks: [{ name: 'ci', state: 'failed' }], labels: ['needs-person'] }));
	github.set(913, clean({ checks: [{ name: 'ci', state: 'failed' }] }));
	for (const pr of [911, 912, 913])
		await deliver('check_suite', {
			action: 'completed',
			check_suite: {
				head_sha: `h${pr}`,
				head_branch: `feat/${pr}`,
				conclusion: 'failure',
				pull_requests: [{ number: pr, head: { ref: `feat/${pr}` } }]
			}
		});
	expect(woken()).toEqual([911]);
	expect(fired[0]).toContain('PR #911 needs its worker: gates / gates failure.');
});

test("a judge red only on the intent's open todos is the worker's own work in progress", async () => {
	await intentWithPr(921);
	github.set(
		921,
		clean({
			checks: [{ name: 'maia judge', state: 'failed', title: '0 failed, 0 not reported, 2 open' }]
		})
	);
	await deliver('check_run', {
		action: 'completed',
		check_run: { head_sha: 'h921', pull_requests: [{ number: 921, head: { ref: 'feat/921' } }] }
	});
	expect(woken()).toEqual([]);
});

test("Neon's schedule sweeps what no event woke: a quiet draft, and a delegation whose draft never opened", async () => {
	await intentWithPr(931);
	github.set(931, clean({ draft: true, pushed_at: new Date(Date.now() - 2 * HOUR).toISOString() }));
	const { id } = await run('intent.create', { title: 'Delegated, never opened' });
	await run('intent.delegate', { intent: id, to: 'claude' });
	expect(fired).toHaveLength(1);
	fired.length = 0;
	// The fire was sent, then the draft never opened; 30 minutes pass.
	await sql(`UPDATE intent SET delegated_at = now() - interval '30 minutes' WHERE id = $1`, [id]);
	await sql(
		`UPDATE forge_outbox SET sent_at = now() - interval '30 minutes' WHERE key = 'fire:' || $1`,
		[id]
	);
	const r = await pass();
	expect(woken()).toEqual([931]);
	expect(fired.filter((t) => t.startsWith('Start intent'))).toHaveLength(1);
	expect(fired.find((t) => t.startsWith('Start intent'))).toContain(id);
	expect(r.swept.woken.join(' ')).toContain('#931');
	expect(r.swept.refired).toHaveLength(1);
	// The next pass, ten minutes on: fired within 20 minutes, nothing is fired again.
	fired.length = 0;
	await pass();
	expect(fired).toEqual([]);
	expect(read('api/ops/pipeline-survey.ts')).toContain('sweepAll(ctx)');
});

test('while the task refuses, the wake waits in the outbox and a second sweep adds no fire', async () => {
	const id = await intentWithPr(941);
	github.set(941, clean({ conflict: true }));
	refuse = true;
	await pass();
	await pass();
	const rows = await sql(`SELECT sent_at FROM forge_outbox WHERE key = 'fire:' || $1`, [id]);
	expect(rows).toEqual([{ sent_at: null }]);
});

test('without the task token nothing is fired, and nothing asks GitHub', async () => {
	const { setFire } = await import('../api/cloud-worker');
	setFire(null);
	try {
		const id = await intentWithPr(951);
		github.set(951, clean({ conflict: true }));
		const r = await pass();
		expect(r.swept).toEqual({ woken: [], refired: [] });
		expect(await sql(`SELECT 1 FROM forge_outbox WHERE key = 'fire:' || $1`, [id])).toEqual([]);
		expect(fired).toEqual([]);
	} finally {
		setFire(async (text) => {
			fired.push(text);
			if (refuse) throw new Error('claude /fire: 429');
		});
	}
});

test('one needs() decides, in live; a wake is a fire, never a GitHub write', async () => {
	const { ADAPTERS } = await import('../api/actors');
	expect(ADAPTERS.claudeTasks as readonly string[]).toEqual(['fire']);
	expect(ADAPTERS.github as readonly string[]).not.toContain('label');
	expect(read('api/ops/stall-sweep.ts')).toContain("from '../stall'");
	expect(read('api/ops/stall-sweep.ts')).not.toMatch(/sendAll|kind: 'label'/);
});
