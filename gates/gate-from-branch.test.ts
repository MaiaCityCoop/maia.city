// G (I-228) Live proposes new gate versions from the intent's own branch. I-206's worker carried
// 81 gate sources (~430 KB) through the model as base64 because gate.define takes a source only
// inline. Now gate.from_branch { intent, commit } reads each changed gates/ file at that commit
// through the forge (the one GitHub seam) and proposes a new version of every gate whose
// spec.path it is: same runner, spec, rule and tolerance, the source stored by hash. Only the
// session holding the intent's claim may call it, the commit must be on the intent's branch and
// the bytes are read at that commit, and a proposal still waits for the judge at merge.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import type { Forge } from '../api/forge';
import { defHash } from '../api/gates';
import { blobHash } from '../api/ops/intents';
import { activeGate } from '../test/helpers/active-gate';
import { ada, bob, useBrain } from '../test/helpers/brain';

const { run, sql } = useBrain('gate-from-branch');
const person = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };

const PUSHED = '1'.repeat(40);
const OLDER = '2'.repeat(40);
const ELSEWHERE = '3'.repeat(40);
const BRANCH = 'avenMAIA/i-from-branch';
const bytes = (s: string) => new TextEncoder().encode(s);

/** The branch at PUSHED, against main: two gate files changed, and files no gate measures. */
const AT_PUSHED: Record<string, string> = {
	'gates/fb-a.test.ts': '// a, second version',
	'gates/fb-b.test.ts': '// b, second version',
	'gates/fb-same.test.ts': '// same',
	'gates/fb-new.test.ts': '// a new gate goes through gate.define'
};
const COMPARE = [
	{ path: 'gates/fb-a.test.ts', status: 'modified' },
	{ path: 'gates/fb-b.test.ts', status: 'modified' },
	{ path: 'gates/fb-same.test.ts', status: 'modified' },
	{ path: 'gates/fb-new.test.ts', status: 'added' },
	{ path: 'gates/fb-gone.test.ts', status: 'removed' },
	{ path: 'api/elsewhere.ts', status: 'modified' }
];

let reads: { path: string; sha: string }[] = [];
let gates: Record<string, { id: string; def_hash: string }> = {};

async function fakeGithub(onRead?: () => Promise<void>) {
	const forge: Forge = {
		check: async () => {},
		pulls: async () => ({}),
		history: async (ref) => (ref === BRANCH ? [PUSHED, OLDER] : [ELSEWHERE]),
		compare: async (base, head) => {
			if (base !== 'main' || head !== PUSHED) throw new Error(`compared ${base}...${head}`);
			return COMPARE;
		},
		raw: async (path, sha) => {
			reads.push({ path, sha });
			if (path === COMPARE[0].path) await onRead?.();
			if (sha !== PUSHED || !(path in AT_PUSHED)) throw new Error(`no ${path} at ${sha}`);
			return bytes(AT_PUSHED[path]);
		}
	};
	(await import('../api/forge')).setForge(forge);
}
afterEach(async () => {
	reads = [];
	(await import('../api/forge')).setForge(null);
});

const gate = (path: string, src: string, rule = '>= 1', tolerance = 0.05) => ({
	title: `Measures ${path}`,
	runner: 'metric',
	spec: { path },
	rule,
	tolerance,
	strength: 'measured',
	scope: 'global',
	source: { base64: Buffer.from(src).toString('base64') }
});

beforeAll(async () => {
	gates = {
		a: await activeGate(ada, gate('gates/fb-a.test.ts', '// a, first version', '>= 3', 0.02)),
		b: await activeGate(ada, gate('gates/fb-b.test.ts', '// b, first version')),
		same: await activeGate(ada, gate('gates/fb-same.test.ts', '// same'))
	};
});

let nextPr = 9228;
async function claimed(title: string, by = ada) {
	const i = await run('intent.create', { title }, by);
	const c = await run('intent.claim', { intent: i.id }, by);
	await run('intent.update', { intent: i.id, branch: BRANCH, pr_number: nextPr++ }, by);
	return { id: i.id as string, token: c.claim.token as number };
}

test('the holder proposes a new version of every changed gate file in one call', async () => {
	await fakeGithub();
	const i = await claimed('Rewords two gates');
	const out = await run('gate.from_branch', { intent: i.id, commit: PUSHED });

	const before = await run('gate.get', { id: gates.a.id });
	const want = (src: string, rule: string, tolerance: number, path: string) =>
		defHash({
			runner: 'metric',
			spec: { path },
			rule,
			tolerance,
			source_hash: blobHash(bytes(src))
		});
	expect(out.proposed.map((p: any) => [p.gate, p.path, p.def_hash, p.source_hash]).sort()).toEqual(
		[
			[
				gates.a.id,
				'gates/fb-a.test.ts',
				want(AT_PUSHED['gates/fb-a.test.ts'], '>= 3', 0.02, 'gates/fb-a.test.ts'),
				blobHash(bytes(AT_PUSHED['gates/fb-a.test.ts']))
			],
			[
				gates.b.id,
				'gates/fb-b.test.ts',
				want(AT_PUSHED['gates/fb-b.test.ts'], '>= 1', 0.05, 'gates/fb-b.test.ts'),
				blobHash(bytes(AT_PUSHED['gates/fb-b.test.ts']))
			]
		].sort()
	);
	expect(out.skipped).toEqual(
		expect.arrayContaining([
			{ path: 'gates/fb-same.test.ts', why: 'unchanged' },
			{ path: 'gates/fb-new.test.ts', why: expect.stringContaining('gate.define') },
			{ path: 'gates/fb-gone.test.ts', why: expect.stringContaining('removed') }
		])
	);
	expect(out.skipped.map((s: any) => s.path)).not.toContain('api/elsewhere.ts');

	// The bytes come from the pushed commit, never from the branch's moving head.
	expect(reads.length).toBeGreaterThan(0);
	expect(reads.every((r) => r.sha === PUSHED)).toBe(true);

	// Proposed on the intent, not active: the gate keeps its version until the judge applies the PR.
	expect(before.def_hash).toBe(gates.a.def_hash);
	const changes = await sql(
		`SELECT gate_id, def_hash FROM gate_change WHERE intent_id = $1 AND applied_at IS NULL`,
		[i.id]
	);
	expect(changes.map((c) => c.gate_id).sort()).toEqual([gates.a.id, gates.b.id].sort());
	const stored = await sql(`SELECT size FROM blob WHERE hash = $1`, [
		blobHash(bytes(AT_PUSHED['gates/fb-a.test.ts']))
	]);
	expect(stored[0]?.size).toBe(bytes(AT_PUSHED['gates/fb-a.test.ts']).length);
});

test('only the session holding the intent claim may call it', async () => {
	await fakeGithub();
	const i = await claimed('Held by Ada');
	await expect(run('gate.from_branch', { intent: i.id, commit: PUSHED }, bob)).rejects.toThrow(
		'claimed'
	);
	await run('intent.release', { intent: i.id, token: i.token });
	await expect(run('gate.from_branch', { intent: i.id, commit: PUSHED })).rejects.toThrow(
		'not_holder'
	);
	await expect(run('gate.from_branch', { intent: i.id, commit: PUSHED }, person)).rejects.toThrow(
		'not_holder'
	);
	expect(reads).toEqual([]);
});

test("the commit must be on the intent's own branch", async () => {
	await fakeGithub();
	const i = await claimed('Names a stray commit');
	await expect(run('gate.from_branch', { intent: i.id, commit: ELSEWHERE })).rejects.toThrow(
		'bad_input'
	);
	await run('intent.update', { intent: i.id, branch: null });
	await expect(run('gate.from_branch', { intent: i.id, commit: PUSHED })).rejects.toThrow(
		'bad_input'
	);
	expect(reads).toEqual([]);
	const none = await sql(`SELECT 1 FROM gate_change WHERE intent_id = $1`, [i.id]);
	expect(none).toEqual([]);
});

test('without a forge it says so and proposes nothing', async () => {
	const i = await claimed('No GitHub here');
	await expect(run('gate.from_branch', { intent: i.id, commit: PUSHED })).rejects.toThrow(
		'no_forge'
	);
});

test('a same-holder reclaim during network reads invalidates every proposal', async () => {
	const i = await claimed('Superseded review');
	await fakeGithub(async () => {
		await run('intent.release', { intent: i.id, token: i.token });
		await run('intent.claim', { intent: i.id });
	});
	await expect(run('gate.from_branch', { intent: i.id, commit: PUSHED })).rejects.toThrow(
		'not_holder'
	);
	expect(await sql('SELECT 1 FROM gate_change WHERE intent_id=$1', [i.id])).toEqual([]);
});
