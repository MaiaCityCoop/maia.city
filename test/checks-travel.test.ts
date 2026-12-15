// I-467: checks travel with their intent. The real composition over a real repository, the real
// measurement of new and old versions, and the real plan, report, stage, signature and observation.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { generateKeyPair, SignJWT } from 'jose';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CI_ISSUER, CI_REPOSITORY, CI_SUBJECT } from '../api/ci';
import { digest, sourceHash, type Reading } from '../api/gates/snapshot';
import { collect, collectOld, type SnapshotAssignment } from '../delivery/verify';
import { seedGateChanges } from './helpers/active-gate';
import { b64, gateDef, recordingForge } from './helpers/fixtures';
import { fixtureGit } from './helpers/git';
import { useLocal } from './helpers/local';
import { register as passkey } from './helpers/release-key';
import { scannerTree } from './helpers/scanner-tree';

const approvals = new Map<number, { head: string; branch: string; review: string }>();
const recorder = recordingForge({
	pulls: async (numbers) =>
		Object.fromEntries(
			numbers.map((n) => [
				n,
				{ conflict: false, review: false, queued: false, checks: [], approved: approvals.get(n) }
			])
		)
});
const webhook = 'isolated-review-key';
const { ctx, run, sql, actors } = useLocal('checks-travel', {
	forge: recorder.forge,
	env: { MAIA_GITHUB_WEBHOOK_SECRET: webhook }
});
const dir = mkdtempSync(join(tmpdir(), 'maia-travel-'));
const git = fixtureGit(dir);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const holds = (file: string, word: string) =>
	`import {test,expect} from 'bun:test';import {readFileSync} from 'node:fs';
test('holds',()=>expect(readFileSync('${file}','utf8')).toContain('${word}'));\n`;
const ALWAYS = "import {test} from 'bun:test';\ntest('holds',()=>{});\n";
const put = (path: string, data: string) => {
	mkdirSync(dirname(join(dir, path)), { recursive: true });
	writeFileSync(join(dir, path), data);
};
const commit = () => {
	git('add', '-A', '-f', '.');
	git('commit', '-q', '--allow-empty', '-m', 'fixture');
	return git('rev-parse', 'HEAD');
};
const gates: Record<string, { id: string; name: string }> = {};
let runner = '';
const define = (name: string, source: string, more: object = {}) =>
	run('gate.define', {
		...gateDef(`gates/${name}.test.ts`, { source: { base64: b64(source) } }),
		...more
	}) as Promise<{ id: string; def_hash: string }>;
const START = {
	plain: holds('src/plain.txt', 'one'),
	guard: holds('src/guard.txt', 'safe'),
	gone: holds('src/gone.txt', 'here'),
	kept: holds('src/kept.txt', 'kept')
};

beforeAll(async () => {
	git('init', '-q');
	for (const [key, value] of [
		['user.name', 'Fixture'],
		['user.email', 'fixture@example.invalid']
	])
		git('config', '--local', key, value);
	for (const path of scannerTree) put(path, '{}');
	put('src/plain.txt', 'one');
	put('src/guard.txt', 'safe');
	put('src/gone.txt', 'here');
	put('src/kept.txt', 'kept');
	const { id: first } = await run('intent.create', { title: 'The checks of today' });
	for (const [name, source] of Object.entries(START)) {
		put(`gates/${name}.test.ts`, source);
		const { id } = await define(name, source, {
			intent: first,
			skill: name === 'guard' ? 'Security' : 'Coding'
		});
		const [{ seq }] = await sql('select seq from gate where id=$1', [id]);
		gates[name] = { id, name: 'G-' + seq };
	}
	await seedGateChanges(actors.admin, first);
	runner = commit();
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { register } = await import('../api/ops/snapshot');
	const set = await policyPlan(ctx, first);
	expect(set.required).toHaveLength(4);
	await register(ctx.db.pool, set);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		runner,
		set.policy,
		runner
	]);
});

let pr = 0;
/** An intent with its branch from the verified tip, its check changes and its admission. */
async function intent(
	title: string,
	files: Record<string, string | null>,
	checks: (id: string) => Promise<unknown> = async () => {}
) {
	const [{ verified }] = await sql('select verified from delivery.stream');
	git('checkout', '-q', '--detach', verified);
	for (const [path, data] of Object.entries(files))
		if (data === null) git('rm', '-q', path);
		else put(path, data);
	const head = commit();
	const { id } = await run('intent.create', { title, state: 'working' });
	await checks(id);
	const branch = 'test/' + id;
	const number = ++pr;
	approvals.set(number, { head, branch, review: 'review-' + number });
	await sql('update intent set branch=$2,pr_number=$3 where id=$1', [id, branch, number]);
	const review = digest('review', [id, number, approvals.get(number), []]);
	const [{ change }] = await sql('select delivery.admit($1,$2,$3)::text as change', [
		id,
		head,
		review
	]);
	const [{ seq }] = await sql('select seq from intent where id=$1', [id]);
	return { id, name: 'I-' + seq, change: change as string, head };
}

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
async function send(op: string, body: object, env?: 'next' | 'live', run_id = '1') {
	keys ??= await generateKeyPair('RS256');
	const { audience, snapshotResponse, stageWorkflow, workflow } = await import(
		'../api/ops/snapshot'
	);
	const token = await new SignJWT({
		repository: CI_REPOSITORY,
		ref: 'refs/heads/main',
		event_name: 'workflow_dispatch',
		workflow_ref: env ? stageWorkflow : workflow,
		run_id,
		run_attempt: '1',
		sha: runner,
		workflow_sha: runner,
		...(env ? { environment: env, sub: CI_SUBJECT + ':environment:' + env } : {})
	})
		.setIssuer(CI_ISSUER)
		.setAudience(audience(body as never))
		.setIssuedAt()
		.setExpirationTime('1m')
		.setJti(crypto.randomUUID())
		.setProtectedHeader({ alg: 'RS256' })
		.sign(keys.privateKey);
	const response = await snapshotResponse(
		new Request('https://localhost/ci/snapshot.' + op, {
			method: 'POST',
			headers: { authorization: 'Bearer ' + token },
			body: JSON.stringify(body)
		}),
		true,
		() => ctx.db.pool,
		async () => keys.publicKey,
		ctx.ports.forge,
		ctx.files
	);
	return { status: response.status, body: (await response.json()) as any };
}

async function composed() {
	const { gitPublisher } = await import('../delivery/publish');
	const { composeNext } = await import('../delivery/compose');
	const { inspect } = gitPublisher(ctx.db.pool, dir, undefined, runner);
	return composeNext(ctx.db.pool, dir, inspect, async (_, tip) => tip);
}

/** Composes, asks Live for the assignment, measures the real tree and reports. */
async function verify(tamper: (r: Reading[]) => Reading[] = (r) => r) {
	const job = await composed();
	if (!job?.tip) return { job, results: null, readings: [], target: null, old: [] };
	const [{ manifest }] = await sql('select manifest from delivery.snapshot where id=$1', [job.id]);
	const target = { snapshot: job.id, candidate: job.tip, manifest };
	const run_id = String(1000 + Number(job.id));
	await sql('update delivery.snapshot set requested_at=now(),runner_sha=$2 where id=$1', [
		job.id,
		runner
	]);
	await sql('select delivery.assign($1,$2)', [job.id, run_id]);
	const plan = await send('plan', target, undefined, run_id);
	expect(plan.status).toBe(200);
	const { checks, old = [] } = plan.body as SnapshotAssignment;
	const ws = mkdtempSync(join(tmpdir(), 'maia-travel-ws-'));
	try {
		git('clone', '-q', '--shared', '--no-checkout', '--', dir, ws);
		git('-C', ws, 'checkout', '-q', '--detach', job.tip);
		const readings: Reading[] = await collect(ws, { checks }, 1);
		readings.push(...(await collectOld(ws, old)));
		// The old versions leave nothing behind.
		expect(git('-C', ws, 'status', '--porcelain')).toBe('');
		const report = { ...target, bundle: digest('bundle', job.id), readings: tamper(readings) };
		const result = await send('report', report, undefined, run_id);
		return { job, target, old, readings, results: result, bundle: report.bundle, run_id };
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
}
type Verified = Awaited<ReturnType<typeof verify>>;
function details(v: Verified, env: 'next' | 'live') {
	const site = digest('site', v.job!.id);
	const { snapshot, candidate } = v.target!;
	const health = digest('deployment', [snapshot, candidate, v.bundle, env, v.bundle, site]);
	return {
		...v.target!,
		artifact: v.bundle!,
		verifier: v.run_id!,
		details: { bundle: v.bundle!, site, health }
	};
}
const stage = (v: Verified) => send('stage', details(v, 'next'), 'next', '7' + v.run_id);
async function sign(renew = false) {
	const review = await run('release.pending', { renew });
	const key = await passkey(sql, actors.admin.id, crypto.randomUUID());
	const { challenge } = await run('release.challenge', {
		release: review.id,
		digest: review.digest,
		renew
	});
	const { receipt } = await run('release.sign', {
		release: review.id,
		response: key(challenge),
		renew
	});
	return receipt as string;
}
/** What the live job does with a signature, through its own functions: select, confirm, reserve. */
async function authorize(v: Verified, signature: string) {
	const { selectAuthorization } = await import('../delivery/authorization');
	const { confirmReview } = await import('../delivery/deploy-host');
	const { deploymentReview } = await import('../api/ops/deploy-review');
	const chosen = await selectAuthorization(ctx.db.pool, 'live', v.job!.id);
	expect(chosen).toMatchObject({ env: 'live', runner, signature, candidate: v.target!.candidate });
	const review = (request: Request) => deploymentReview(request, true, ctx, ctx.ports.forge);
	const confirm = (reserve: boolean) =>
		confirmReview({ review }, chosen as never, webhook, new AbortController().signal, reserve);
	await confirm(false);
	await confirm(true);
	expect(await selectAuthorization(ctx.db.pool, 'live', v.job!.id)).toEqual(chosen);
}
/** A second approval of the same heads asks for the owner's consent again, over the same checks. */
async function renewed(v: Verified, first: string) {
	const reviews = new Map([...approvals].map(([n, a]) => [n, a.review]));
	for (const a of approvals.values()) a.review += '-again';
	const receipt = await sign(true);
	expect(receipt).not.toBe(first);
	await authorize(v, receipt);
	expect(reviews.size).toBe(approvals.size);
	return receipt;
}
async function observe(v: Verified, signature: string) {
	return send('observe', { ...details(v, 'live'), signature }, 'live', '8' + v.run_id);
}
const force = async () => {
	const [{ policy, required }] = await sql(
		'select s.policy,p.required::text[] as required from delivery.stream s join delivery.policy p on p.digest=s.policy'
	);
	return { policy, required: required as string[] };
};
const gate = async (id: string) =>
	(await sql('select state,def_hash from gate where id=$1', [id]))[0];
const brief = (checks: any[]) =>
	checks.map((c) => [
		c.name,
		c.before && c.after ? 'changed' : c.after ? 'added' : 'removed',
		c.old?.value ?? null
	]);

test('ten intents, four of them with changed checks, reach live in one release with one signature', async () => {
	const before = await force();
	const changed = await intent(
		'A changed check',
		{ 'src/plain.txt': 'two', 'gates/plain.test.ts': holds('src/plain.txt', 'two') },
		(i) => define('plain', holds('src/plain.txt', 'two'), { intent: i, id: gates.plain.id })
	);
	let fresh = { id: '', def_hash: '' };
	const added = await intent(
		'An added check',
		{ 'src/new.txt': 'new', 'gates/new.test.ts': holds('src/new.txt', 'new') },
		async (i) => {
			fresh = await define('new', holds('src/new.txt', 'new'), { intent: i });
		}
	);
	const removed = await intent(
		'A removed check',
		{ 'src/gone.txt': null, 'gates/gone.test.ts': null },
		(i) => run('gate.retire', { id: gates.gone.id, intent: i })
	);
	const weakened = await intent(
		'A weakened Security check',
		{ 'src/guard.txt': 'open', 'gates/guard.test.ts': ALWAYS },
		(i) => define('guard', ALWAYS, { intent: i, id: gates.guard.id })
	);
	const plain = [];
	for (let n = 0; n < 6; n++) plain.push(await intent('Plain ' + n, { [`src/p${n}.txt`]: 'x' }));

	const v = await verify();
	expect(v.job!.conflicts).toEqual([]);
	expect(v.job!.members).toHaveLength(10);
	expect(v.results).toMatchObject({ status: 200 });
	expect(Object.values(v.results!.body)).not.toContain(false);
	// Only the Security check runs in its old version, and what it says decides nothing.
	expect(v.old.map((o) => o.path)).toEqual(['gates/guard.test.ts']);
	expect(v.results!.body).not.toHaveProperty(v.old[0].key);
	expect(await force()).toEqual(before);
	expect((await stage(v)).status).toBe(200);

	const review = await run('release.pending');
	expect(brief(review.checks)).toEqual([
		[gates.guard.name, 'changed', 0],
		[gates.plain.name, 'changed', null],
		[gates.gone.name, 'removed', null],
		[expect.any(String), 'added', null]
	]);
	expect(review.checks[0]).toMatchObject({
		skill: 'Security',
		old: { value: 0, pass: false },
		intents: [weakened.name]
	});
	expect(review.checks[2]).toMatchObject({ loosens: true, after: null, intents: [removed.name] });
	expect(review.intents).toHaveLength(10);
	// What the person reads is what the judge derived: nothing on the way adds, drops or rewords it.
	const { releaseChecks } = await import('../api/ops/policy-plan');
	const { ops } = await import('../api/ops');
	const { releaseOps } = await import('../api/ops/release');
	expect(review.checks).toEqual(JSON.parse(JSON.stringify(await releaseChecks(ctx, v.job!.id))));
	for (const own of releaseOps)
		expect(ops.find((o) => o.name === own.name)!.run === (own.run as unknown)).toBe(true);

	const first = await sign();
	expect(await force()).toEqual(before);
	expect((await gate(gates.gone.id)).state).toBe('active');
	// The signature must still be provable from what the database gives back, and renewable.
	const receipt = await renewed(v, first);
	// Live installs nothing when the observation fails.
	const wrong = { ...details(v, 'live'), signature: 'f'.repeat(64) };
	expect((await send('observe', wrong, 'live', '8' + v.run_id)).status).toBe(409);
	expect(await force()).toEqual(before);
	expect((await observe(v, receipt)).status).toBe(200);

	const after = await force();
	expect(after.required).toHaveLength(4);
	expect(after.policy).not.toBe(before.policy);
	expect(await gate(gates.gone.id)).toMatchObject({ state: 'retired' });
	expect(await gate(fresh.id)).toEqual({ state: 'active', def_hash: fresh.def_hash });
	expect(
		await sql('select intent_id from gate_change where applied_at is null and intent_id=any($1)', [
			[changed, added, removed, weakened].map((i) => i.id)
		])
	).toEqual([]);
	// The history names the same signature, so the next tool signature finds the set in force.
	expect(
		await sql(
			'select policy,receipt,jsonb_array_length(changes) as n from delivery.policy_request where signed_at is not null'
		)
	).toEqual([{ policy: after.policy, receipt, n: 4 }]);
	expect(await sql("select count(*)::int as n from delivery.board where phase='live'")).toEqual([
		{ n: 10 }
	]);
	expect(plain).toHaveLength(6);
	expect(existsSync(dir)).toBe(true);
	expect(sourceHash(Buffer.from(ALWAYS))).toBe(review.checks[0].after.source);
});

const SAFE = holds('src/guard.txt', 'open');
const stateOf = async (change: string) =>
	(await sql('select state from delivery.change where id=$1', [change]))[0].state;
/** Verifies until nothing waits, as live does after a red batch. */
async function drain() {
	const runs: Verified[] = [];
	for (let v = await verify(); v.job; v = await verify()) runs.push(v);
	return runs;
}
async function ship(v: Verified) {
	expect((await stage(v)).status).toBe(200);
	const signature = await sign();
	await authorize(v, signature);
	expect((await observe(v, signature)).status).toBe(200);
}

test('an intent whose new check is empty, skipped or does not run leaves with its checks, and the rest goes on', async () => {
	const before = await force();
	const bad: Record<string, string> = {
		empty: "import 'bun:test';\n",
		skipped: "import {test} from 'bun:test';\ntest.skip('holds',()=>{});\n",
		quits: "import {test} from 'bun:test';\nprocess.exit(0);\ntest('holds',()=>{});\n",
		red: holds('src/kept.txt', 'nowhere')
	};
	for (const [name, source] of Object.entries(bad)) {
		let id = '';
		const wrong = await intent('Bad ' + name, { [`gates/${name}.test.ts`]: source }, async (i) => {
			({ id } = await define(name, source, { intent: i }));
		});
		const good = await intent('Good beside ' + name, { [`src/${name}.txt`]: 'x' });
		// A check that gives no answer ends the run; the lease then runs out and the batch splits.
		for (let tries = 0; tries < 8 && (await stateOf(good.change)) !== 'verified'; tries++)
			await verify().catch(() =>
				sql("update delivery.snapshot set deadline=now()-interval '1 s' where state='active'")
			);
		expect(await stateOf(good.change)).toBe('verified');
		expect(await stateOf(wrong.change)).not.toBe('verified');
		expect((await gate(id)).state).toBe('draft');
		await sql("update delivery.change set state='superseded' where id=$1", [wrong.change]);
		await sql("update delivery.snapshot set deadline=now()-interval '1 s' where state='active'");
	}
	const [{ policy }] = await sql(
		"select policy from delivery.snapshot where state='green' order by id desc limit 1"
	);
	expect(policy).toBe(before.policy);
});

test('two members changing one check: the second waits and is judged alone; one whose bytes differ is refused (I-484)', async () => {
	const two = (word: string) => holds('src/plain.txt', 'two') + '// ' + word + '\n';
	const own = (word: string) => (i: string) =>
		define('plain', two(word), { intent: i, id: gates.plain.id });
	const a = await intent('First', { 'gates/plain.test.ts': two('a') }, own('a'));
	const b = await intent('Second', { 'src/b.txt': 'x' }, own('a'));
	const undeclared = await intent('Says nothing', { 'gates/kept.test.ts': ALWAYS });
	const lies = await intent('Says something else', { 'gates/kept.test.ts': ALWAYS }, (i) =>
		define('kept', holds('src/kept.txt', 'kept') + '// other\n', { intent: i, id: gates.kept.id })
	);
	const fine = await intent('Beside them', { 'src/c.txt': 'x' });
	const runs = await drain();
	const [v] = runs;
	// I-484: no merge conflict among them; each names the rule that kept it out, and so do its card
	// and what its builder reads.
	expect(v.job!.conflicts).toEqual([]);
	const why = [
		`${gates.plain.name} is already changed by ${a.name}`,
		'gates/kept.test.ts is missing or not the bytes its check declares',
		'gates/kept.test.ts is missing or not the bytes its check declares'
	];
	expect(v.job!.refused).toEqual(
		[b, undeclared, lies].map((i, n) => ({ id: i.change, why: why[n] }))
	);
	// Kept out by a rule, so not counted as merge conflicts (delivery.rates).
	const [{ refused }] = await sql('select refused from delivery.snapshot where id=$1', [v.job!.id]);
	expect(refused.map(String)).toEqual([b, undeclared, lies].map((i) => String(i.change)));
	// The second waited only for the first: back in line, judged alone on the new base, where the
	// same version is already there, so it lands too. Only the rule-breakers stay refused.
	expect(runs[1].job).toMatchObject({ members: [String(b.change)], refused: [] });
	expect(
		await sql('select state,reason from delivery.board where id=any($1) order by id', [
			[b, undeclared, lies].map((i) => i.change)
		])
	).toEqual([
		{ state: 'verified', reason: null },
		...why.slice(1).map((reason) => ({ state: 'refused', reason }))
	]);
	const { redOf } = await import('../api/ops/reviews');
	const said = await redOf(ctx, {
		head: b.head,
		revision_head: b.head,
		revision_state: 'refused',
		revision_reason: why[1]
	} as never);
	expect(said).toContain(`Live refused it: ${why[1]}.`);
	expect(said).not.toContain('Merge');
	for (const i of [a, fine]) expect(await stateOf(i.change)).toBe('verified');
	// Only the newest verified tip goes to next: it holds both, with the one version they share.
	await ship(runs.at(-1)!);
	const { def_hash } = await gate(gates.plain.id);
	for (const i of [a, b])
		expect(await sql('select def_hash from gate_change where intent_id=$1', [i.id])).toEqual([
			{ def_hash }
		]);
});

test('an intent that also changes the judge stays out with its checks', async () => {
	const source = holds('src/kept.txt', 'kept') + '// judge\n';
	const i = await intent(
		'Change a check and how it is run',
		{ 'gates/kept.test.ts': source, 'delivery/fixture.ts': 'weaker' },
		(id) => define('kept', source, { intent: id, id: gates.kept.id })
	);
	const [v] = await drain();
	expect([v.job!.tip, v.job!.conflicts]).toEqual([null, []]);
	expect(v.job!.refused).toEqual([
		{ id: i.change, why: 'delivery/fixture.ts differs from the signed runner' }
	]);
});

test('not signing is enough: a following change puts the check back and everything is judged by it again', async () => {
	const before = await force();
	// The guard of today says 'holds' to anything. First it becomes a real check again.
	const real = await intent('A real guard', { 'gates/guard.test.ts': SAFE }, (i) =>
		define('guard', SAFE, { intent: i, id: gates.guard.id })
	);
	const [first] = await drain();
	await ship(first);
	expect((await force()).policy).not.toBe(before.policy);
	const strong = await force();

	const weak = await intent(
		'Weaker again',
		{ 'src/guard.txt': 'broken', 'gates/guard.test.ts': ALWAYS },
		(i) => define('guard', ALWAYS, { intent: i, id: gates.guard.id })
	);
	const [refused] = await drain();
	expect((await stage(refused)).status).toBe(200);
	const review = await run('release.pending');
	expect(review.checks).toHaveLength(1);
	expect(review.checks[0]).toMatchObject({ skill: 'Security', old: { value: 0, pass: false } });
	// Samuel does not sign. Nothing of it is in force.
	expect(await force()).toEqual(strong);

	// Later work builds on it, and the check that comes back judges that work too.
	const later = await intent('Built on it', { 'src/later.txt': 'x' });
	const half = await intent('Only the check comes back', { 'gates/guard.test.ts': SAFE }, (i) =>
		define('guard', SAFE, { intent: i, id: gates.guard.id })
	);
	await drain();
	expect(await stateOf(later.change)).toBe('verified');
	expect(await stateOf(half.change)).toBe('failed'); // the broken code is still there
	const back = await intent(
		'Check and code come back',
		{ 'src/guard.txt': 'open', 'gates/guard.test.ts': SAFE },
		(i) => define('guard', SAFE, { intent: i, id: gates.guard.id })
	);
	const [whole] = await drain();
	expect(await stateOf(back.change)).toBe('verified');
	expect((await stage(whole)).status).toBe(200);
	// Changed and restored: no check differs from what is in force, so none is named.
	const clean = await run('release.pending');
	expect(clean.checks).toBeUndefined();
	expect(clean.intents.map((i: any) => i.id)).toEqual(
		expect.arrayContaining([weak.id, later.id, back.id])
	);
	const signature = await sign();
	await authorize(whole, signature);
	expect((await observe(whole, signature)).status).toBe(200);
	expect(await force()).toEqual(strong);
	expect(real.id).not.toBe(weak.id);
	expect(
		await sql(
			'select count(*)::int as n from gate_change where applied_at is null and intent_id=any($1)',
			[[weak.id, back.id]]
		)
	).toEqual([{ n: 0 }]);
});

test('a missing, changed or invented old result refuses the stage, the review and the deployment', async () => {
	const weak = await intent(
		'Weaker once more',
		{ 'src/guard.txt': 'broken', 'gates/guard.test.ts': ALWAYS },
		(i) => define('guard', ALWAYS, { intent: i, id: gates.guard.id })
	);
	let asked = '';
	const missing = await verify((r) => {
		asked = r.at(-1)!.key;
		return r.slice(0, -1);
	});
	expect(missing.results).toMatchObject({ status: 400, body: { error: 'invalid_measurements' } });
	await sql("update delivery.snapshot set deadline=now()-interval '1 s' where state='active'");
	const unable = await verify((r) => r.map((x) => (x.key === asked ? { ...x, value: null } : x)));
	expect(unable.results!.status).toBe(200);
	const { snapshot } = unable.target!;
	const readings = (change: (r: Reading[]) => Reading[]) =>
		sql('update delivery.snapshot set readings=$2 where id=$1', [
			snapshot,
			JSON.stringify(
				change(unable.readings.map((x) => (x.key === asked ? { ...x, value: null } : x)))
			)
		]);
	await readings((r) => r.map((x) => (x.key === asked ? { ...x, value: 1 } : x)));
	expect(await stage(unable)).toMatchObject({ status: 400, body: { error: 'old_result_changed' } });
	await readings((r) => r);
	expect((await stage(unable)).status).toBe(200);
	const review = await run('release.pending');
	// It could not run, and the card says so as a failure.
	expect(review.checks[0].old).toEqual({ value: null, limit: null, pass: false });
	for (const change of [
		(r: Reading[]) => r.map((x) => (x.key === asked ? { ...x, value: 1 } : x)),
		(r: Reading[]) => r.filter((x) => x.key !== asked)
	]) {
		await readings(change);
		await expect(run('release.pending')).rejects.toThrow();
		await expect(
			run('release.challenge', { release: review.id, digest: review.digest })
		).rejects.toThrow();
	}
	await readings((r) => r);
	expect((await run('release.pending')).digest).toBe(review.digest);
	// A check that changes its words or its place is another review.
	const [{ title }] = await sql('select title from gate_def where gate_id=$1 and def_hash=$2', [
		gates.guard.id,
		review.checks[0].after.def_hash
	]);
	const rename = (t: string) =>
		sql('update gate_def set title=$3 where gate_id=$1 and def_hash=$2', [
			gates.guard.id,
			review.checks[0].after.def_hash,
			t
		]);
	await rename('Harmless');
	expect((await run('release.pending')).digest).not.toBe(review.digest);
	await rename(title);
	await expect(run('gate.skill', { gate: gates.guard.id, skill: 'Coding' })).rejects.toThrow(
		'security_gate'
	);

	const receipt = await sign();
	await authorize(unable, receipt);
	const { signedChecks } = await import('../api/ops/policy-activation');
	expect((await signedChecks(ctx, snapshot)).changes).toHaveLength(1);
	// A set that is not the signed one is found before live changes, and never comes into force.
	const strong = await force();
	const drop = (v: string | null) =>
		sql('update gate_change set def_hash=$2 where intent_id=$1', [weak.id, v]);
	await drop(null);
	await expect(signedChecks(ctx, snapshot)).rejects.toThrow('unsigned_checks');
	expect((await observe(unable, receipt)).status).toBe(400);
	expect(await force()).toEqual(strong);
	expect(await sql('select observed from delivery.release where snapshot=$1', [snapshot])).toEqual([
		{ observed: null }
	]);
	await drop(review.checks[0].after.def_hash);
	expect((await observe(unable, receipt)).status).toBe(200);
	expect((await force()).policy).not.toBe(strong.policy);
});

test('a proposal that became looser than what is in force stays out, and a metric travels like any check', async () => {
	const path = 'gates/arch/size.ts';
	const metric = (value: number) => `console.log(${value});\n`;
	const held = (rule: string, source: string, i: string, id?: string) =>
		run('gate.define', {
			...gateDef(path, { runner: 'metric', rule, source: { base64: b64(source) } }),
			intent: i,
			...(id ? { id } : {})
		}) as Promise<{ id: string }>;
	let id = '';
	await intent('A metric', { [path]: metric(2) }, async (i) => {
		({ id } = await held('<= 9', metric(2), i));
	});
	await ship((await drain())[0]);
	expect((await gate(id)).state).toBe('active');

	// Both start from 9. The stricter one is in force before the other is verified.
	const { id: late } = await run('intent.create', { title: 'Allows 5', state: 'working' });
	await held('<= 5', metric(2), late, id);
	await intent('Allows 3', {}, (i) => held('<= 3', metric(2), i, id));
	await ship((await drain())[0]);
	const strict = await force();
	const loose = await intent('Carries the late one', { 'src/late.txt': 'x' }, (i) =>
		sql('update gate_change set intent_id=$2 where intent_id=$1', [late, i])
	);
	const [v] = await drain();
	expect([v.job!.tip, v.job!.conflicts]).toEqual([null, []]);
	const [{ name }] = await sql("select 'G-'||seq as name from gate where id=$1", [id]);
	expect(v.job!.refused).toEqual([
		{ id: loose.change, why: `its check change for ${name} is looser` }
	]);
	expect(await stateOf(loose.change)).toBe('refused');
	expect(await force()).toEqual(strict);
});

test('a difference nobody accounts for is refused, never shown as nothing', async () => {
	const { checkChanges, policyPlan } = await import('../api/ops/policy-plan');
	const set = await policyPlan(ctx, []);
	expect(await checkChanges(ctx, set, [])).toEqual([]);
	const fewer = { ...set, required: set.required.slice(1), versions: set.versions };
	await expect(checkChanges(ctx, fewer, [])).rejects.toThrow('unexplained_check_change');
	// A check that is active but not in force cannot leave unseen either.
	const loose = await define('loose', ALWAYS, {
		intent: (await run('intent.create', { title: 'L' })).id
	});
	await sql("update gate set state='active',def_hash=$2 where id=$1", [loose.id, loose.def_hash]);
	const { id } = await run('intent.create', { title: 'Retires it', state: 'working' });
	await run('gate.retire', { id: loose.id, intent: id });
	const { assertDerivable } = await import('../api/ops/policy-plan');
	await expect(assertDerivable(ctx, id)).rejects.toThrow('unexplained_check_change');
	await sql("update gate set state='draft' where id=$1", [loose.id]);
});

/** I-484: a version as it was stored, past the refusals of gate.define. */
async function version(gate: string, path: string, rule = '<= 90', runner = 'duration') {
	const { storeBlob } = await import('../api/ops/blob-store');
	const { defHash } = await import('../api/gates');
	const source_hash = await storeBlob(ctx, new TextEncoder().encode(path), 'text/plain');
	const def = { runner, spec: { path }, rule, tolerance: 0, source_hash };
	const def_hash = defHash(def);
	const store = async () => {
		const { storeVersion } = await import('../api/ops/gate-changes');
		await storeVersion(ctx, gate, def as never, def_hash, path, undefined);
		return def_hash;
	};
	return { def, def_hash, store };
}

/** I-484: a gate from before the cutover, with a runner nothing runs any more. */
async function historical(path: string, skill: string | null = null) {
	const id = crypto.randomUUID();
	const { def, def_hash, store } = await version(id, path);
	await sql(
		`insert into gate (id,title,runner,spec,rule,strength,state,def_hash,skill_id)
 values ($1,$2,'duration',$3,$4,'measured','active',$5,(select id from skill where name=$6))`,
		[id, path, JSON.stringify(def.spec), def.rule, def_hash, skill]
	);
	await store();
	return { id, def_hash };
}

test('an intent retires historical gates in the open, a Security one too, and changing one stays refused', async () => {
	const { assertDerivable } = await import('../api/ops/policy-plan');
	const old = await historical('stage/live');
	const guard = await historical('runtime/invariants', 'Security');
	const name = async (id: string) =>
		'G-' + (await sql('select seq from gate where id=$1', [id]))[0].seq;
	const before = await force();
	const retires = await intent('Retires two duration gates', { 'src/retired.txt': 'x' }, (i) =>
		run('gate.retire', { id: old.id, intent: i }).then(() =>
			run('gate.retire', { id: guard.id, intent: i })
		)
	);
	await assertDerivable(ctx, retires.id);
	const [v] = await drain();
	expect(v.job!.conflicts).toEqual([]);
	expect(v.old).toEqual([]);
	expect(await stateOf(retires.change)).toBe('verified');
	expect((await stage(v)).status).toBe(200);
	const { checks } = await run('release.pending');
	const gone = (g: { id: string; def_hash: string }, skill: string | null) =>
		expect.objectContaining({
			skill,
			before: expect.objectContaining({ key: null, runner: 'duration', def_hash: g.def_hash }),
			after: null,
			loosens: true,
			intents: [retires.name]
		});
	expect(checks).toEqual([gone(guard, 'Security'), gone(old, null)]);
	expect(checks.map((c: { name: string }) => c.name)).toEqual([
		await name(guard.id),
		await name(old.id)
	]);
	const signature = await sign();
	await authorize(v, signature);
	expect((await observe(v, signature)).status).toBe(200);
	for (const g of [old, guard]) expect(await gate(g.id)).toMatchObject({ state: 'retired' });
	expect((await force()).required).toEqual(before.required);

	// A new version of a historical gate is no retirement, historical or runnable: it is refused.
	const kept = await historical('stage/next');
	for (const [rule, runner] of [
		['<= 30', 'duration'],
		['== 1', 'test']
	]) {
		const def_hash = await (await version(kept.id, 'stage/next', rule, runner)).store();
		const { id } = await run('intent.create', { title: 'Changes it', state: 'working' });
		await sql(
			'insert into gate_change(intent_id,gate_id,def_hash,proposed_by) values($1,$2,$3,$4)',
			[id, kept.id, def_hash, 'test']
		);
		await expect(assertDerivable(ctx, id)).rejects.toThrow('policy_review_required');
		await sql('delete from gate_change where intent_id=$1', [id]);
	}
});

test('the words of a check are signed or they stay, and a waiting check keeps its place', async () => {
	const { def_hash } = await gate(gates.kept.id);
	const { id } = await run('intent.create', { title: 'Renames it', state: 'working' });
	const rename = (title: string, source = START.kept) =>
		define('kept', source, { intent: id, id: gates.kept.id, title });
	await expect(rename('Spelling of button labels')).rejects.toThrow('words_in_force');
	// The same words change nothing, and new words come with a new version.
	expect((await rename('gates/kept.test.ts')).def_hash).toBe(def_hash);
	await run('gate.withdraw', { intent: id, id: gates.kept.id });
	const source = START.kept + '// reworded\n';
	const reworded = await intent('New words', { 'gates/kept.test.ts': source }, (i) =>
		define('kept', source, { intent: i, id: gates.kept.id, title: 'Kept is still kept' })
	);
	await expect(rename('Something else', source)).rejects.toThrow('words_in_force');
	for (const skill of ['Security', 'Delivery'])
		await expect(run('gate.skill', { gate: gates.kept.id, skill })).rejects.toThrow(
			'check_waiting'
		);
	const [v] = await drain();
	expect((await stage(v)).status).toBe(200);
	const [named] = (await run('release.pending')).checks;
	expect([named.before.title, named.after.title]).toEqual([
		'gates/kept.test.ts',
		'Kept is still kept'
	]);
	const signature = await sign();
	await authorize(v, signature);
	expect((await observe(v, signature)).status).toBe(200);
	expect(await stateOf(reworded.change)).toBe('verified');
	await run('gate.skill', { gate: gates.kept.id, skill: 'Coding' });
});

test('live gets no permission to deploy a release whose checks are not the signed ones', async () => {
	const source = START.kept + '// last\n';
	const one = await intent('One more', { 'gates/kept.test.ts': source }, (i) =>
		define('kept', source, { intent: i, id: gates.kept.id })
	);
	const [v] = await drain();
	expect((await stage(v)).status).toBe(200);
	const signature = await sign();
	const set = (def: string | null) =>
		sql('update gate_change set def_hash=$2 where intent_id=$1', [one.id, def]);
	const [{ def_hash }] = await sql('select def_hash from gate_change where intent_id=$1', [one.id]);
	await set(null);
	await expect(authorize(v, signature)).rejects.toThrow('withdrawn');
	expect(await sql('select effects from delivery.release where snapshot=$1', [v.job!.id])).toEqual([
		{ effects: 'unused' }
	]);
	await set(def_hash);
	await authorize(v, signature);
	expect((await observe(v, signature)).status).toBe(200);
});

test('once a signed release is observed, the next one goes to staging at once', async () => {
	const steps = async () =>
		((await run('pipeline.steps')) as { step: string; started: number }[]).filter((s) =>
			s.step.startsWith('next:')
		);
	await intent('S1', { 'src/s1.txt': 'x' });
	const [s1] = await drain();
	expect((await stage(s1)).status).toBe(200);
	await intent('S2', { 'src/s2.txt': 'x' });
	const [s2] = await drain();
	// S2 is on its way to next when S1 is signed: its stage is refused, as its members still move.
	const [going] = await steps();
	await sql(
		`insert into forge_outbox(key,kind,adapter,body,sent_at) values($1,'advance','github','{}',now())`,
		[going.step + '#1']
	);
	expect((await steps())[0]).toMatchObject({ step: going.step, started: 1 });
	const signature = await sign();
	expect((await stage(s2)).status).toBe(409);
	expect(await steps()).toEqual([]);
	await authorize(s1, signature);
	expect((await observe(s1, signature)).status).toBe(200);
	const [again] = await steps();
	expect(again).toMatchObject({ started: 0 });
	expect(again.step).not.toBe(going.step);
	expect((await stage(s2)).status).toBe(200);
});

test('a check in the verified base stays as it was verified, even when a repair of its intent failed', async () => {
	const source = START.kept + '// verified\n';
	const first = await intent('Verified with its check', { 'gates/kept.test.ts': source }, (i) =>
		define('kept', source, { intent: i, id: gates.kept.id })
	);
	await drain();
	expect(await stateOf(first.change)).toBe('verified');
	// I-462: a repair takes the place of the verified commit, and fails. The first one stays in the base.
	await sql("update delivery.change set state='superseded' where id=$1", [first.change]);
	await sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'failed')", [
		first.id,
		'e'.repeat(40),
		'd'.repeat(64)
	]);
	for (const edit of [
		() => run('gate.withdraw', { intent: first.id, id: gates.kept.id }),
		() => run('gate.retire', { intent: first.id, id: gates.kept.id }),
		() => define('kept', START.kept, { intent: first.id, id: gates.kept.id }),
		() => define('kept', source, { intent: first.id, id: gates.kept.id, title: 'Other words' })
	])
		await expect(edit()).rejects.toThrow(/revision_pinned|words_in_force/);
	await expect(run('gate.skill', { gate: gates.kept.id, skill: 'Security' })).rejects.toThrow(
		'check_waiting'
	);
	// Everybody else goes on, and another intent may change that check after it.
	const next = START.kept + '// verified, then changed\n';
	const other = await intent('Changes it after', { 'gates/kept.test.ts': next }, (i) =>
		define('kept', next, { intent: i, id: gates.kept.id })
	);
	const [v] = await drain();
	expect(await stateOf(other.change)).toBe('verified');
	await ship(v);
	expect((await gate(gates.kept.id)).def_hash).toBe(
		(await sql('select def_hash from gate_change where intent_id=$1', [other.id]))[0].def_hash
	);
});

test('the way out: a verified snapshot that can never be released gives the base back, and work goes on', async () => {
	const script = readFileSync('delivery/way-back/free-the-base.sql', 'utf8');
	const free = async () => {
		try {
			await ctx.db.pool.query(script);
		} catch (error) {
			await ctx.db.pool.query('rollback');
			throw error;
		}
	};
	const tip = async () => (await sql('select verified,policy from delivery.stream'))[0];
	const live = await intent('Live before it', { 'src/before.txt': 'x' });
	await ship((await drain())[0]);
	expect(await stateOf(live.change)).toBe('verified');
	const before = await tip();
	await expect(free()).rejects.toThrow('nothing to take out');

	// Two snapshots stand on it, with a changed check, and one intent still waits.
	const source = START.kept + '// cannot be released\n';
	const stuck = await intent('Cannot be released', { 'gates/kept.test.ts': source }, (i) =>
		define('kept', source, { intent: i, id: gates.kept.id })
	);
	const [first] = await drain();
	expect((await stage(first)).status).toBe(200);
	const onTop = await intent('Stands on it', { 'src/on-top.txt': 'x' });
	await drain();
	const waiting = await intent('Waits', { 'src/waits.txt': 'x' });

	// Neither way forward is open: that is the state this is for.
	const key = await passkey(sql, actors.admin.id, crypto.randomUUID());
	const { id: asks } = await run('intent.create', { title: 'Repaired tool', state: 'working' });
	const tool = async (next: string) => {
		const at = await tip();
		await sql('select delivery.request_policy($1,$2,$3,$4,null)', [
			asks,
			at.verified,
			next,
			at.policy
		]);
		const request = await run('policy.pending');
		const { challenge } = await run('policy.challenge', {
			id: request.id,
			digest: request.digest
		});
		return run('policy.sign', { id: request.id, response: key(challenge) });
	};
	await sql(
		`insert into delivery.policy_request(intent,base,runner,policy,changes,signed_at,receipt)
 select $1,verified,runner,policy,'[]',now(),$2 from delivery.stream`,
		[asks, 'c'.repeat(64)]
	);
	await expect(tool('9'.repeat(40))).rejects.toThrow('delivery_busy');

	// It refuses what it must not decide: a running verification, an open signature, a gap.
	const refused = async (what: string, put: string, back: string) => {
		const was = JSON.stringify(await sql('select * from delivery.change order by id'));
		await sql(put);
		const at = await tip();
		await expect(free()).rejects.toThrow(what);
		expect(await tip()).toEqual(at);
		await sql(back);
		expect(JSON.stringify(await sql('select * from delivery.change order by id'))).toBe(was);
	};
	const { snapshot } = first.target!;
	await refused(
		'is being verified',
		`update delivery.stream set active=${snapshot}`,
		'update delivery.stream set active=null'
	);
	await refused(
		'a signed release is not observed',
		`update delivery.release set receipt='${'e'.repeat(64)}' where snapshot=${snapshot}`,
		`update delivery.release set receipt=null where snapshot=${snapshot}`
	);
	await refused(
		'does not stand on the one before',
		`update delivery.snapshot set base='${'1'.repeat(40)}' where id=${snapshot}`,
		`update delivery.snapshot set base='${before.verified}' where id=${snapshot}`
	);

	const force_ = await force();
	await free();
	expect(await tip()).toEqual(before);
	expect(await force()).toEqual(force_);
	expect(await stateOf(live.change)).toBe('verified');
	expect((await sql('select phase from delivery.board where intent=$1', [live.id]))[0].phase).toBe(
		'live'
	);
	for (const i of [stuck, onTop, waiting]) expect(await stateOf(i.change)).toBe('failed');
	expect(await run('release.pending')).toBeNull();
	await expect(free()).rejects.toThrow('nothing to take out');

	// The repaired tool can be signed now, and the same check change goes all the way to live.
	await tool('9'.repeat(40));
	expect((await sql('select runner from delivery.stream'))[0].runner).toBe('9'.repeat(40));
	await sql('update delivery.stream set runner=$1', [runner]); // this fixture has one tool's tree
	await run('gate.withdraw', { intent: stuck.id, id: gates.kept.id });
	const again = await intent('Released after all', { 'gates/kept.test.ts': source }, (i) =>
		define('kept', source, { intent: i, id: gates.kept.id })
	);
	await ship((await drain())[0]);
	expect(await stateOf(again.change)).toBe('verified');
	expect((await force()).policy).not.toBe(force_.policy);
});
