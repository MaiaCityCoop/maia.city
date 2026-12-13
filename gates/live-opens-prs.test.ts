import { recordingForge } from '../test/helpers/fixtures';
import { sampleRuntime } from '../test/helpers/deploy-host';
// G (I-299) Bookkeeping leaves GitHub's runners: live opens an intent's PR itself, and no workflow
// only relays. On 2026-12-10 Actions ran 19 of its 20 jobs at once and PR gate runs waited up to
// 275 s for a runner, while about 200 small runs only relayed: Open PR 40 (a dispatched workflow
// that minted the App's token to call one REST endpoint), Needs fixing 31 and Zernio webhook 14
// (both on workflow_run). Now:
//   - intent.pr has live open (or update, and mark ready) the PR of the intent's branch as the App,
//     through the outbox (one 'pr' write per branch); only the claim holder may, and the title must
//     name the intent so live links it on GitHub's opened delivery;
//   - scripts/pr.ts, scripts/open-pr.ts and open-pr.yml are gone, and the worker brief says intent.pr;
//   - no workflow starts on workflow_run but Promote, which leaves with its actor slice (I-266);
//     Zernio's webhook is ensured by the live deploy itself.
import { afterEach, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { PrCall } from '../api/forge-pr';
import { ada, bob, useBrain } from '../test/helpers/brain';

const { provide, run, sql } = useBrain('live-opens-prs');

const BRANCH = 'avenMAIA/i-live-opens-prs';
type Opened = { branch: string; title: string; body: string; draft: boolean };

async function fakeGithub(opened: Opened[]) {
	const { forge } = recordingForge({
		openPr: async (o) => {
			opened.push(o);
			return 299;
		}
	});
	provide('forge', forge);
}
afterEach(async () => provide('forge', null));

async function held(title: string) {
	const i = await run('intent.create', { title }, ada);
	await run('intent.claim', { intent: i.id }, ada);
	await run('intent.update', { intent: i.id, branch: BRANCH }, ada);
	const [row] = (await sql('SELECT seq::text AS seq FROM intent WHERE id = $1', [i.id])) as {
		seq: string;
	}[];
	return { id: i.id as string, name: `I-${row.seq}` };
}

test("the holder has live open its branch's PR as the App, through the outbox", async () => {
	const opened: Opened[] = [];
	await fakeGithub(opened);
	const i = await held('Opens its own PR');
	const out = await run(
		'intent.pr',
		{ intent: i.id, title: `Opens its own PR (${i.name})`, body: 'What changed.' },
		ada
	);
	expect(out.sent).toBe('sent');
	expect(out.branch).toBe(BRANCH);
	expect(opened).toMatchObject([
		{ branch: BRANCH, title: `Opens its own PR (${i.name})`, body: 'What changed.', draft: false }
	]);
	const rows = await sql(`SELECT key, kind, adapter FROM forge_outbox WHERE kind = 'pr'`);
	expect(rows).toContainEqual({ key: `pr:${BRANCH}`, kind: 'pr', adapter: 'github' });
});

test('only the holder, with a title naming the intent, from a branch a PR may come from', async () => {
	const opened: Opened[] = [];
	await fakeGithub(opened);
	const i = await held('Guards its PR');
	const title = `Guards its PR (${i.name})`;
	await expect(run('intent.pr', { intent: i.id, title, body: '' }, bob)).rejects.toThrow(
		/claimed|not_holder/
	);
	await expect(
		run('intent.pr', { intent: i.id, title: 'Guards its PR (I-1)', body: '' }, ada)
	).rejects.toThrow(/bad_input/);
	await run('intent.update', { intent: i.id, branch: 'main' }, ada);
	await expect(run('intent.pr', { intent: i.id, title, body: '' }, ada)).rejects.toThrow(
		/bad_input/
	);
	expect(opened).toEqual([]);
});

/** A stand-in for GitHub's REST and GraphQL as the App sees them. */
function fakeApi(open: { number: number; draft: boolean; node_id: string } | null) {
	const calls: { method: string; path: string; body?: unknown }[] = [];
	const call: PrCall = async (method, path, body) => {
		calls.push({ method, path, ...(body === undefined ? {} : { body }) });
		if (method === 'GET') return open ? [open] : [];
		if (method === 'POST' && path.endsWith('/pulls')) return { number: 301 };
		return {};
	};
	return { call, calls };
}

test('the forge opens a new PR into main, updates an open one, and marks a draft ready', async () => {
	const { openOrUpdatePr } = await import('../api/forge-pr');
	const fresh = fakeApi(null);
	const o = { expectPr: null, branch: BRANCH, title: 'T (I-299)', body: 'B', draft: false };
	expect(await openOrUpdatePr(fresh.call, 'MaiaCityCoop/maia.city', o)).toBe(301);
	expect(fresh.calls[0].path).toBe(
		`/repos/MaiaCityCoop/maia.city/pulls?head=MaiaCityCoop:${encodeURIComponent(BRANCH)}&state=open`
	);
	expect(fresh.calls[1]).toEqual({
		method: 'POST',
		path: '/repos/MaiaCityCoop/maia.city/pulls',
		body: { head: BRANCH, base: 'main', title: 'T (I-299)', body: 'B', draft: false }
	});

	const foreign = fakeApi({ number: 300, draft: true, node_id: 'PR_foreign' });
	for (const expectPr of [null, 301]) {
		await expect(
			openOrUpdatePr(foreign.call, 'MaiaCityCoop/maia.city', { ...o, expectPr })
		).rejects.toThrow('Live receipt');
	}
	expect(foreign.calls.map((c) => c.method)).toEqual(['GET', 'GET']);

	const draft = fakeApi({ number: 300, draft: true, node_id: 'PR_x' });
	expect(await openOrUpdatePr(draft.call, 'MaiaCityCoop/maia.city', { ...o, expectPr: 300 })).toBe(
		300
	);
	expect(draft.calls[1]).toEqual({
		method: 'PATCH',
		path: '/repos/MaiaCityCoop/maia.city/pulls/300',
		body: { title: 'T (I-299)', body: 'B' }
	});
	expect(JSON.stringify(draft.calls[2])).toContain('markPullRequestReadyForReview');

	const ready = fakeApi({ number: 302, draft: false, node_id: 'PR_y' });
	await openOrUpdatePr(ready.call, 'MaiaCityCoop/maia.city', { ...o, expectPr: 302 });
	expect(ready.calls.map((c) => c.method)).toEqual(['GET', 'PATCH']);
	// A worker that keeps its draft open asks for it: the draft stays a draft.
	const kept = fakeApi({ number: 303, draft: true, node_id: 'PR_z' });
	await openOrUpdatePr(kept.call, 'MaiaCityCoop/maia.city', { ...o, expectPr: 303, draft: true });
	expect(kept.calls.map((c) => c.method)).toEqual(['GET', 'PATCH']);
});

const workflows = () =>
	readdirSync('.github/workflows')
		.filter((f) => /\.ya?ml$/.test(f))
		.map((f) => ({
			f,
			w: Bun.YAML.parse(readFileSync(`.github/workflows/${f}`, 'utf8')) as {
				on: Record<string, unknown>;
				jobs: Record<
					string,
					{
						environment?: string;
						if?: string;
						steps?: { run?: string; env?: Record<string, string> }[];
					}
				>;
			}
		}));

test('no runner opens PRs for agents, and no workflow only relays another run', () => {
	for (const f of ['scripts/pr.ts', 'scripts/open-pr.ts', '.github/workflows/open-pr.yml'])
		expect(existsSync(f), f).toBe(false);
	for (const { f, w } of workflows()) {
		const text = readFileSync(`.github/workflows/${f}`, 'utf8');
		expect(text, f).not.toMatch(/open-pr|needs-fixing/);
		// I-266 takes Promote off workflow_run with its actor slice; nothing else starts on one.
		if (f !== 'promote.yml') expect(Object.keys(w.on ?? {}), f).not.toContain('workflow_run');
	}
	const brief = readFileSync('cloud/worker.md', 'utf8');
	expect(brief).toContain('intent.pr');
	expect(brief).not.toMatch(/scripts\/pr\.ts|gh pr create/);
});

test("Zernio's webhook is ensured by the live deploy, with its secrets as env only", () => {
	expect(existsSync('.github/workflows/zernio-webhook.yml')).toBe(false);
	const keys = ['ZERNIO_API_KEY', 'ZERNIO_WEBHOOK_SECRET'];
	const all = workflows();
	const live = all.find(({ f }) => f === 'delivery.yml')!.w.jobs.live;
	expect(live.environment).toBe('live');
	expect(live.if).toBe("github.ref == 'refs/heads/main' && inputs.operation == 'live'");
	const steps = live.steps!.filter((step) => step.run === 'bun --no-env-file delivery/operator.ts');
	expect(steps).toHaveLength(1);
	const env = steps[0].env!;
	const production = sampleRuntime('live');
	const staging = sampleRuntime('next');
	for (const key of keys) {
		const binding = `MAIA_LIVE_${key}`;
		expect(env[binding]).toBe(`\${{ secrets.${key} }}`);
		expect(production[key]).toBeTruthy();
		expect(staging[key]).toBeUndefined();
		// Exempt only the verified Live step bindings from the workflow-wide ban.
		delete env[binding];
	}
	for (const { f, w } of all) expect(JSON.stringify(w), f).not.toMatch(/ZERNIO_|zernio-webhook/i);
});
