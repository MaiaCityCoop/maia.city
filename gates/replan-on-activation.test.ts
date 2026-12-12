// G (I-298) A gate that switches on is measured on every open PR before it can merge. On
// 2026-12-10 #609 (I-259) ran its gates, I-243 merged and switched G-242 on, and #609 merged on its
// older green: main went red on G-242. The check had said 'activated since this run was planned,
// measured on main after the merge'. Now a PR's green counts only against the gates active when
// it is judged: a run that misses a gate activated since it planned is red, names the gate and is
// run again; a merge that activates a gate posts every open PR's check again, so a finished green
// turns red too; and the re-run plans the gates active now, so it measures them and goes green.
// Main keeps I-76: what activates during main's run is measured by main's next run.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { CiClaims } from '../api/ci';
import type { PrFacts } from '../api/stall';
import { activeGate } from '../test/helpers/active-gate';

let run: (name: string, input?: object) => Promise<any>;
let ci: (name: string, input: object, claims: CiClaims) => Promise<any>;
useLocal('gate-activation');
type Check = { sha: string; conclusion: string; summary: string };
const posted: Check[] = [];
const reruns: number[] = [];
const admin = { id: 'u-act', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, admin as never);
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
	const { setForge } = await import('../api/forge');
	setForge({
		check: async (c: Check) => void posted.push(c),
		pulls: async () => ({}),
		heal: async (a: { do: string; run?: number }) => {
			if (a.do === 'rerun' && a.run != null) reruns.push(a.run);
		}
	} as never);
});

const head = (n: number) => String(n).padStart(40, 'c');
const pr = (n: number, attempt = 1): CiClaims => ({
	sha: String(n).padStart(40, 'e'),
	ref: `refs/pull/${n}/merge`,
	pr: n,
	event: 'pull_request',
	runId: String(7000 + n),
	attempt
});
const main: CiClaims = {
	sha: 'a'.repeat(40),
	ref: 'refs/heads/main',
	pr: null,
	event: 'push',
	runId: '6999'
};

/** A gate another intent's merge switches on. */
const switchOn = (title: string) =>
	activeGate(admin, {
		title,
		runner: 'test',
		strength: 'tested',
		scope: 'global',
		spec: { path: `gates/${title}.test.ts` },
		rule: '== 1',
		source: { base64: Buffer.from(`// ${title}`).toString('base64') }
	});
const nameOf = async (id: string) => (await run('gate.get', { id })).name as string;

/** A working intent on PR n, its one todo done and one gate of its own, ready to merge. */
async function ready(n: number) {
	const { id } = await run('intent.create', {
		title: `Ready ${n}`,
		research: 'Read.',
		goal: '## First principles\nOne gate.'
	});
	const t = await run('todo.add', { intent: id, title: 'Build it' });
	await run('gate.define', {
		intent: id,
		title: `ready ${n}`,
		runner: 'test',
		strength: 'tested',
		spec: { path: `gates/ready-${n}.test.ts` },
		rule: '== 1',
		source: { base64: Buffer.from(`// ready ${n}`).toString('base64') }
	});
	await run('intent.move', { intent: id, state: 'defined' });
	await run('intent.move', { intent: id, state: 'working' });
	await run('todo.update', { id: t.id, done: true });
	await run('intent.update', { intent: id, pr_number: n });
	return id as string;
}

type Planned = { gate_id: string; def_hash: string };
const plan = async (c: CiClaims) => (await ci('gate.plan', {}, c)).gates as Planned[];
async function report(c: CiClaims, gates: Planned[]) {
	for (const g of gates)
		await ci('gate.report', { gate_id: g.gate_id, def_hash: g.def_hash, value: 1 }, c);
}
const finish = (c: CiClaims, n: number) => ci('gate.finish', { head_sha: head(n) }, c);

test('a PR run that misses a gate activated since it planned is red and run again', async () => {
	await ready(981);
	const c = pr(981);
	const planned = await plan(c);
	const g = await switchOn('act-alpha');
	await report(c, planned);
	const f = await finish(c, 981);
	expect(f.conclusion).toBe('failure');
	expect(posted.at(-1)!.conclusion).toBe('failure');
	expect(posted.at(-1)!.summary).toContain(await nameOf(g.id));
	expect(reruns).toContain(7981);
});

test("a merge that activates a gate turns an open PR's finished green red", async () => {
	await ready(982);
	const c = pr(982);
	await report(c, await plan(c));
	expect((await finish(c, 982)).conclusion).toBe('success');
	const g = await switchOn('act-beta');
	const last = posted.filter((p) => p.sha === head(982)).at(-1)!;
	expect(last.conclusion).toBe('failure');
	expect(last.summary).toContain(await nameOf(g.id));
	expect(reruns).toContain(7982);
});

test('the re-run plans the gate active now, measures it and goes green', async () => {
	await ready(983);
	const first = pr(983);
	await report(first, await plan(first));
	expect((await finish(first, 983)).conclusion).toBe('success');
	const g = await switchOn('act-gamma');
	const again = pr(983, 2);
	const planned = await plan(again);
	expect(planned.map((p) => p.gate_id)).toContain(g.id);
	await report(again, planned);
	expect((await finish(again, 983)).conclusion).toBe('success');
});

test('main keeps its pinned plan: a gate activated during its run is measured by the next', async () => {
	const planned = await plan(main);
	await switchOn('act-delta');
	await report(main, planned);
	const f = await ci('gate.finish', { head_sha: main.sha }, main);
	expect(f.conclusion).toBe('success');
});

test('a red only for gates activated since wakes no worker at once: live re-runs it', async () => {
	const { needs } = await import('../api/stall');
	const facts = (title: string): PrFacts => ({
		number: 984,
		draft: false,
		labels: [],
		mergeable: 'blocked',
		pushedAt: '2026-12-10T10:00:00Z',
		wokenAt: null,
		checks: [{ name: 'maia judge', conclusion: 'failure', output: { title } }],
		changesRequested: false,
		intent: { name: 'I-984', held: false }
	});
	const now = Date.parse('2026-12-10T10:10:00Z');
	expect(needs(facts('0 failed, 0 not reported, 0 open, 1 activated since'), now)).toBeNull();
	expect(needs(facts('1 failed, 0 not reported, 0 open, 1 activated since'), now)).toBe(
		'maia judge failure'
	);
});
