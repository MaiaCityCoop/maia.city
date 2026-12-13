// G (I-223) Rule evals run on live. The fixed set (api/evals/rule-set.json) needs avenMAIA's model
// key, which only live holds, so a `rule-evals` actor on live plays it: a tick at most once a week,
// and on a deploy whose set or model was never recorded. Each play (one task, with or without its
// rule) is one effect through the outbox's evals adapter, one at a time, so a run stops as soon as
// it has spent its token budget (config.evals). A finished run proposes test/evals/rule-scores.json
// as a PR the App commits and opens through the outbox; G-275 keeps reading that committed file.
// No workflow and no script outside live reads the key.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

process.env.API_URL ??= 'http://localhost:0';
const { actorKind, decide } = await import('../api/actors');
await import('../api/ops/rule-evals-actor');
const { config } = await import('../api/config');
const evals = await import('../api/evals/rule-set');

const actor = actorKind('rule-evals')!;
type Data = Record<string, any>;
let seq = 0;
const step = (s: { state: string; data: Data }, type: string, payload: unknown) => {
	const r = decide(
		actor,
		{ kind: 'rule-evals', key: 'main', ...s },
		{ type, payload, attempt: 1, seq: ++seq }
	);
	return { ...r, state: r.state, data: r.data as Data };
};
const start = () => ({ state: actor.initial, data: structuredClone(actor.data) as Data });
const playOf = (r: { effects: { write: any }[] }) => r.effects[0]?.write;

/** Runs every play to the end, passing the plays `pass` says, spending `tokens` each. */
function runAll(pass: (id: string) => boolean, tokens = 1000) {
	let s: any = step(start(), 'tick', { commit: 'c1' });
	const played: string[] = [];
	while (playOf(s)?.kind === 'play') {
		const id = playOf(s).play.id as string;
		played.push(id);
		s = step(s, 'played', {
			ok: true,
			effect: `play:${id}`,
			id,
			passed: pass(id),
			tokens,
			cost: 0
		});
	}
	return { s, played };
}

test('the actor is declared on live: weekly and on deploy, through the evals and github adapters', () => {
	expect(actor).toBeDefined();
	expect(actor.tick).toEqual({ every_s: config.evals.every_s, deploy: true });
	expect(config.evals.every_s).toBeGreaterThanOrEqual(7 * 86_400);
	expect([...actor.effects].sort()).toEqual(['evals', 'github']);
});

test('a run plays every task with and without its rule, one play at a time, then proposes the recording', () => {
	const set = evals.SET;
	const { s, played } = runAll((id) => id.endsWith('/with'));
	const total = set.rules.reduce((n, r) => n + r.tasks.length * set.repeats * 2, 0);
	expect(played.length).toBe(total);
	expect(new Set(played).size).toBe(total);
	const pr = playOf(s);
	expect(pr.kind).toBe('pr');
	expect(pr.title).not.toMatch(/\(I-\d+\)/); // a proposal for a person, linked to no intent
	expect(pr.files.map((f: any) => f.path)).toEqual(['test/evals/rule-scores.json']);
	const scores = JSON.parse(pr.files[0].content);
	expect(scores.model).toBe(config.ai.model);
	expect(evals.noLift(set, scores)).toEqual([]);
	for (const r of set.rules) expect(scores.rules[r.gate]).toMatchObject({ with: 1, without: 0 });
	expect(s.state).toBe('idle');
	expect(s.data.recorded).toBe(evals.setKey(set, config.ai.model));
});

test('a deploy of a recorded set runs nothing; the weekly tick runs again', () => {
	const { s } = runAll(() => true);
	const deploy = step(s, 'tick', { commit: 'c2' });
	expect(deploy.effects).toEqual([]);
	expect(deploy.state).toBe('idle');
	const weekly = step(deploy, 'tick', { commit: 'c2' });
	expect(playOf(weekly)?.kind).toBe('play');
	expect(weekly.state).toBe('running');
});

test('a run stops once it has spent its token budget, and proposes nothing', () => {
	let s: any = step(start(), 'tick', { commit: 'c1' });
	const big = Math.ceil(config.evals.tokensPerRun / 3);
	for (let i = 0; i < 3; i++) {
		const id = playOf(s).play.id;
		s = step(s, 'played', {
			ok: true,
			effect: `play:${id}`,
			id,
			passed: true,
			tokens: big,
			cost: 0
		});
	}
	expect(s.state).toBe('idle');
	expect(s.effects).toEqual([]);
	expect(s.data.recorded).toBeNull();
	expect(s.say).toMatch(/budget/);
});

test('a play answered twice counts once', () => {
	const s0 = step(start(), 'tick', { commit: 'c1' });
	const id = playOf(s0).play.id;
	const once = step(s0, 'played', { ok: true, effect: 'x', id, passed: true, tokens: 5, cost: 0 });
	const twice = step(once, 'played', {
		ok: true,
		effect: 'x',
		id,
		passed: true,
		tokens: 5,
		cost: 0
	});
	expect(twice.effects).toEqual([]);
	expect(twice.data.run.tokens).toBe(5);
});

test('the forge commits the recording on main to the branch before opening its PR', async () => {
	const { openOrUpdatePr } = await import('../api/forge-pr');
	const calls: { method: string; path: string; body?: any }[] = [];
	const call = async (method: string, path: string, body?: unknown) => {
		calls.push({ method, path, body });
		if (path.endsWith('/git/ref/heads/main')) return { object: { sha: 'm1' } };
		if (path.endsWith('/git/commits/m1')) return { tree: { sha: 't0' } };
		if (path.endsWith('/git/trees')) return { sha: 't1' };
		if (path.endsWith('/git/commits')) return { sha: 'c9' };
		if (path.includes('/git/matching-refs/')) return [];
		if (method === 'GET') return [];
		if (path.endsWith('/pulls')) return { number: 77 };
		return {};
	};
	const files = [{ path: 'test/evals/rule-scores.json', content: '{}\n' }];
	const o = { branch: 'avenMAIA/rule-scores', title: 'T', body: 'B', draft: false, files };
	expect(await openOrUpdatePr(call, 'MaiaCityCoop/maia.city', o)).toBe(77);
	const tree = calls.find((c) => c.path.endsWith('/git/trees'))!;
	expect(tree.body).toEqual({
		base_tree: 't0',
		tree: [{ path: 'test/evals/rule-scores.json', mode: '100644', type: 'blob', content: '{}\n' }]
	});
	const commit = calls.find((c) => c.method === 'POST' && c.path.endsWith('/git/commits'))!;
	expect(commit.body).toMatchObject({ tree: 't1', parents: ['m1'] });
	const ref = calls.find((c) => c.path.endsWith('/git/refs'))!;
	expect(ref.body).toEqual({ ref: 'refs/heads/avenMAIA/rule-scores', sha: 'c9' });
	expect(calls.findIndex((c) => c === ref)).toBeLessThan(
		calls.findIndex((c) => c.path.endsWith('/pulls'))
	);
});

test('no workflow and no script outside live reads the model key or runs the evals', () => {
	const flows = readdirSync('.github/workflows').map((f) => [
		f,
		readFileSync(`.github/workflows/${f}`, 'utf8')
	]);
	for (const [, text] of flows) {
		expect(text.includes('rule-evals')).toBe(false);
		expect(text.includes('REDPILL_API_KEY')).toBe(false);
	}
	const scripts = readdirSync('scripts').filter((f) =>
		readFileSync(`scripts/${f}`, 'utf8').includes('runSet')
	);
	expect(scripts).toEqual([]);
});
