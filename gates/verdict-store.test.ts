// G (I-322) One shared verdict store, written only by the judge from a sandboxed measurer. Slice of
// I-309: a verdict is derived data of (def_hash, input hash). Since I-306 every run of the code
// under test, a PR's too, is measured in the sandbox by main's runner, which traces what the gate
// read. So a PR's verdict is kept under its input hash and another PR with the same inputs reuses
// it, instead of only push runs feeding the store (I-239).
//
// What stays exact (G-346, I-302):
//   - the closure, which files a gate's verdict depends on, comes only from push runs of merged
//     code: a PR's verdict is found only under the hash a trusted manifest gives, so its run read
//     exactly those files with exactly those bytes;
//   - main, next and live never stand on a PR's verdict: they reuse only push runs';
//   - Security gates are never reused on inputs;
//   - every verdict the judge writes is sealed (an HMAC over what it decided); a row it did not
//     write, or one changed since, is never reused.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { CiClaims } from '../api/ci';
import { activeGate, asUser } from '../test/helpers/active-gate';

let run: (name: string, input?: object) => Promise<any>;
let ci: (name: string, input: object, claims: CiClaims) => Promise<any>;
let sql: (q: string, params?: unknown[]) => Promise<any[]>;
useLocal('verdict-store');
const person = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
type Tree = { path: string; type: 'blob' | 'tree' | 'commit'; mode: string; sha: string }[];
const commits = new Map<string, { tree: string; parents: string[]; files: Tree }>();

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, asUser(person));
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
	const { getAdapters } = await import('../api/adapters');
	sql = async (q, params = []) => (await getAdapters().db.pool.query(q, params)).rows;
	const { setForge } = await import('../api/forge');
	const known = (sha: string) => {
		const c = commits.get(sha);
		if (!c) throw new Error('unknown commit');
		return c;
	};
	setForge({
		check: async () => {},
		pulls: async () => ({}),
		commit: async (sha: string) => known(sha),
		tree: async (sha: string) => known(sha).files
	} as never);
});

let n = 0x500;
function commit(files: Record<string, string>) {
	const sha = (++n).toString(16).padStart(40, '0');
	const dirs = new Set<string>();
	for (const p of Object.keys(files)) {
		const parts = p.split('/');
		for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
	}
	const tree: Tree = [
		...[...dirs].map((path) => ({ path, type: 'tree' as const, mode: '040000', sha: `t-${path}` })),
		...Object.entries(files).map(([path, id]) => ({
			path,
			type: 'blob' as const,
			mode: '100644',
			sha: id.padEnd(40, '0')
		}))
	];
	commits.set(sha, { tree: `tree${n}`.padEnd(40, '0'), parents: [], files: tree });
	return sha;
}
const push = (sha: string, branch: 'main' | 'next' = 'main'): CiClaims => ({
	sha,
	ref: `refs/heads/${branch}`,
	pr: null,
	event: 'push',
	branch,
	runId: `p${branch}${sha}`
});
const pr = (sha: string, number: number): CiClaims => ({
	sha,
	ref: `refs/pull/${number}/merge`,
	pr: number,
	event: 'pull_request',
	runId: `r${number}${sha}`
});

type G = { id: string; def_hash: string; name: string };
async function gate(title: string, skill?: string): Promise<G> {
	const g = (await activeGate(person, {
		title,
		runner: 'test',
		spec: { path: `gates/${title}.test.ts` },
		rule: '== 1',
		strength: 'tested',
		scope: 'global',
		...(skill ? { skill } : {}),
		source: { base64: Buffer.from(`// ${title}`).toString('base64') }
	})) as { id: string; def_hash: string };
	const list = await run('gate.list', { limit: 500 });
	const name = (list.gates ?? list).find((x: { id: string }) => x.id === g.id)?.name as string;
	return { ...g, name };
}
const report = (claims: CiClaims, g: G, value: number, files?: string[]) =>
	ci(
		'gate.report',
		{ gate_id: g.id, def_hash: g.def_hash, value, ...(files ? { inputs: { files } } : {}) },
		claims
	);
const missingOf = async (claims: CiClaims) =>
	(await ci('gate.reuse', {}, claims)).missing as string[];

const BASE = { 'bun.lock': 'lock1', 'package.json': 'pkg1', 'api/s.ts': 's1', 'README.md': 'r1' };
const READS = ['f:package.json', 'f:api/s.ts'];

let store: G;
test("a PR reuses another PR's verdict on the same inputs; the closure came from main", async () => {
	store = await gate('store-alpha');
	// main's runner measured the gate on merged code: the trusted closure is READS.
	await report(push(commit(BASE)), store, 1, READS);
	// PR 51 changes a file the gate read: measured in the sandbox, kept under its input hash.
	const changed = { ...BASE, 'api/s.ts': 's2' };
	const a = commit(changed);
	expect(await missingOf(pr(a, 51))).toContain(store.name);
	await report(pr(a, 51), store, 1, READS);
	// PR 52 holds the same bytes for every file the gate read: it reuses PR 51's verdict.
	const b = commit({ ...changed, 'README.md': 'r2' });
	expect(await missingOf(pr(b, 52))).not.toContain(store.name);
});

test("main and next never stand on a PR's verdict: they measure it", async () => {
	const merged = commit({ ...BASE, 'api/s.ts': 's2', 'README.md': 'r3' });
	expect(await missingOf(push(merged))).toContain(store.name);
	expect(await missingOf(push(merged, 'next'))).toContain(store.name);
});

test("a PR's own manifest never becomes a closure another run trusts", async () => {
	const lone = await gate('store-beta');
	const a = commit({ ...BASE, 'api/t.ts': 't1' });
	await report(pr(a, 53), lone, 1, ['f:api/t.ts']);
	const b = commit({ ...BASE, 'api/t.ts': 't1', 'README.md': 'r4' });
	expect(await missingOf(pr(b, 54))).toContain(lone.name);
});

test('a Security gate is measured again on a PR whatever another PR measured', async () => {
	const sec = await gate('store-security', 'Security');
	await report(push(commit(BASE)), sec, 1, READS);
	const changed = { ...BASE, 'api/s.ts': 's3' };
	await report(pr(commit(changed), 55), sec, 1, READS);
	expect(await missingOf(pr(commit({ ...changed, 'README.md': 'r5' }), 56))).toContain(sec.name);
});

test('every verdict is sealed by the judge; an unsealed or altered row is never reused', async () => {
	const g = await gate('store-gamma');
	const main = commit({ ...BASE, 'api/u.ts': 'u1' });
	const v = await report(push(main), g, 1, ['f:api/u.ts']);
	const [row] = await sql('SELECT seal FROM verdict WHERE id = $1', [v.verdict]);
	expect(row?.seal).toMatch(/^[0-9a-f]{64}$/);
	const twin = () => commit({ ...BASE, 'api/u.ts': 'u1', 'README.md': `r${++n}` });
	expect(await missingOf(pr(twin(), 57))).not.toContain(g.name);
	// Changed outside the judge (moved to another PR, a value turned into a pass): no seal holds.
	await sql('UPDATE verdict SET pr_number = coalesce(pr_number, 0) + 1000 WHERE gate_id = $1', [
		g.id
	]);
	expect(await missingOf(pr(twin(), 58))).toContain(g.name);
	// Measured again, sealed again: reused again.
	await report(push(commit({ ...BASE, 'api/u.ts': 'u1', 'README.md': 'r9' })), g, 1, [
		'f:api/u.ts'
	]);
	expect(await missingOf(pr(twin(), 59))).not.toContain(g.name);
	// A row the judge never wrote, however plausible, has no seal.
	await sql('UPDATE verdict SET seal = NULL WHERE gate_id = $1', [g.id]);
	expect(await missingOf(pr(twin(), 60))).toContain(g.name);
	// Nor does the same tree stand on one: the commit the judge passed is measured again.
	expect(await missingOf(push(main))).toContain(g.name);
});

test("the reporter keeps a sandboxed run's manifest, and drops one it cannot read", async () => {
	const { acceptResults } = await import('../scripts/gate-results');
	const plan = [{ gate_id: 'g1', def_hash: 'd1' }];
	const base = { gate_id: 'g1', def_hash: 'd1', value: 1, ms: 5, log: '', sandboxed: true };
	expect(acceptResults(plan, [{ ...base, inputs: { files: READS } }])[0]?.inputs).toEqual({
		files: READS
	});
	for (const bad of [{ files: 'f:x' }, { files: [1] }, { hash: 'abc' }, null])
		expect(acceptResults(plan, [{ ...base, inputs: bad } as never])[0]?.inputs).toBeUndefined();
	// main's runner records what each gate read on the measuring job too, not only on pushes.
	const runner = await Bun.file(new URL('../scripts/gate-runner.ts', import.meta.url)).text();
	expect(runner).toMatch(/const RECORDS = \(MODE === null \|\| MODE === 'measure'\)/);
});
