import { releaseFixture } from '../test/helpers/release-fixture';
import { verifyArtifact } from './artifact';
import { testFile } from './verify';
// Run against a new disposable PostgreSQL cluster on a private Unix socket only.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { collect, type SnapshotAssignment } from './verify';
import { plan, sourceHash, verdicts, bind, manifest, digest } from '../api/gates/snapshot';
import { generateKeyPair, SignJWT } from 'jose';
import { CI_ISSUER, CI_REPOSITORY } from '../api/ci';
import {
	audience,
	register,
	snapshotResponse,
	dispatchSnapshot,
	workflow,
	stageWorkflow,
	type StageReport,
	type Target,
	type Report
} from '../api/ops/snapshot';
import { gitPublisher } from './publish';
import { scannerTree } from '../test/helpers/scanner-tree';
import { composeNext } from './compose';

const dir = mkdtempSync(join(tmpdir(), 'maia-integration-'));
const db = new pg.Pool({ host: dir, port: 54839, database: 'postgres', max: 72 });
const run = (bin: string, ...args: string[]) =>
	execFileSync(bin, args, { cwd: dir, encoding: 'utf8' }).trim();
const git = (...args: string[]) => run('git', ...args);
const hash = (x: string) => createHash('sha256').update(x).digest('hex');
const rows = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows;
const one = async (sql: string, p: unknown[] = []) => (await rows(sql, p))[0];
let started = false;
try {
	run('initdb', '-A', 'trust', '-D', 'data', '--no-locale', '-E', 'UTF8');
	run('pg_ctl', '-D', 'data', '-o', `-k ${dir} -h '' -p 54839`, '-l', 'log', 'start');
	started = true;
	await db.query(
		readFileSync(
			new URL('../db/migrations/env/20261209232522_forge_outbox.sql', import.meta.url),
			'utf8'
		)
	);
	await db.query('alter table forge_outbox add column adapter text');
	for (const file of [
		'20261212190447_delivery.sql',
		'20261212191500_delivery_consent.sql',
		'20261212193400_delivery_sign.sql',
		'20261212195000_delivery_fence.sql',
		'20261212215500_delivery_policy.sql',
		'20261212220800_delivery_membership.sql',
		'20261212232200_delivery_rates.sql'
	]) {
		await db.query(readFileSync(new URL('../db/migrations/env/' + file, import.meta.url), 'utf8'));
	}
	git('init', '-q');
	git('config', 'user.name', 'Local fixture');
	git('config', 'user.email', 'fixture@example.invalid');
	git('init', '-q', '--bare', 'remote.git');
	git('remote', 'add', 'origin', join(dir, 'remote.git'));
	for (const path of scannerTree) {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), '{}');
		git('add', path);
	}
	const file = join(dir, 'shared.ts');
	const lines = Array.from(
		{ length: 100 },
		(_, n) => `export const item${n} = 0;\n// after ${n}\n\n`
	);
	function commit(body: string[], parent?: string) {
		writeFileSync(file, body.join(''));
		git('add', 'shared.ts');
		return git(
			'commit-tree',
			git('write-tree'),
			...(parent ? ['-p', parent] : []),
			'-m',
			'fixture'
		);
	}
	const files = [
		[
			'safety.test.ts',
			`import {test,expect} from 'bun:test';import * as items from './shared';test('all fields',()=>expect(Object.keys(items)).toHaveLength(100));`
		],
		[
			'values.test.ts',
			`import {test,expect} from 'bun:test';import {item67} from './shared';test('reject item 67',()=>expect(item67).toBe(0));`
		],
		[
			'extra.test.ts',
			`import {test,expect} from 'bun:test'; import {item0} from './shared'; test('preserve first edit',()=>expect(item0).toBe(1));`
		]
	];
	const inventory = files.map(([path, src]) => {
		writeFileSync(join(dir, path), src);
		git('add', path);
		return { path, source: sourceHash(Buffer.from(src)) };
	});
	const tasks = inventory.map((i) => testFile(i.source, i.path));

	const checks = tasks.slice(0, 2);
	const work = plan(checks, tasks);
	assert.deepEqual(work.candidate, [tasks[2]]);
	assert.equal(plan(checks, [testFile(hash('changed'), inventory[0].path)]).candidate.length, 1);
	const moved = testFile(inventory[0].source, 'other/path.test.ts');
	assert.equal(moved.definition, tasks[0].definition);
	assert.notEqual(moved.key, tasks[0].key);
	assert.equal(
		plan([bind({ ...checks[0].check, filter: 'one' }, inventory[0].path)], tasks).candidate.length,
		3
	);
	assert.throws(() => testFile('1234', 'test.ts'));
	await assert.rejects(collect(dir, { checks: [{ ...checks[0], path: inventory[1].path }] }, 1));
	const base = commit(lines);
	const runtime = { toolchain: hash(Bun.version), environment: hash('local') };
	const inputs = {
		...runtime,
		dependencies: sourceHash(Buffer.from('{}')),
		runner: digest('runner', base)
	};
	const manifestOf = (tip: string) =>
		manifest(work, { ...inputs, tree: digest('tree', git('rev-parse', tip + '^{tree}')) });

	const change = (n: number, v: number) =>
		commit(
			lines.map((l, i) => (i === n ? l.replace('= 0', '= ' + v) : l)),
			base
		);
	const heads = Array.from({ length: 65 }, (_, n) => change(n, 1));
	const other = change(0, 2);
	await assert.rejects(
		register(db, { ...work, required: [...work.required, work.required[0]] }),
		/Invalid registry/
	);
	await register(db, work);
	await register(db, work);
	const { publicKey, privateKey } = await generateKeyPair('RS256');
	const keys = async () => publicKey;
	const runner = base;
	const sign = (payload: Target | Report | StageReport, changes: Record<string, string> = {}) =>
		new SignJWT({
			repository: CI_REPOSITORY,
			ref: 'refs/heads/main',
			workflow_ref: workflow,
			workflow_sha: runner,
			sha: runner,
			event_name: 'workflow_dispatch',
			run_id: payload.snapshot,
			run_attempt: '1',
			...changes
		})
			.setProtectedHeader({ alg: 'RS256' })
			.setIssuedAt()
			.setExpirationTime('2m')
			.setJti(randomUUID())
			.setAudience(audience(payload))
			.setIssuer(CI_ISSUER)
			.sign(privateKey);
	await rows('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [
		base,
		work.policy
	]);
	await rows(
		'create table intent(id uuid primary key, pr_number serial, branch text); create table intent_need(intent_id uuid,need_id uuid,level text)'
	);
	const approvals = new Map<number, { head: string; review: string; branch: string }>();
	const batches: number[] = [];
	const admit = async (h: string, d: string[] = [], i = randomUUID()) => {
		const branch = 'change/' + i;
		const { pr_number: pr } = await one(
			'insert into intent(id,branch) values ($1,$2) returning pr_number',
			[i, branch]
		);
		const approval = { branch, head: h, review: 'review-' + pr };
		approvals.set(pr, approval);
		return (
			await one('select delivery.admit($1,$2,$3,$4) as id', [
				i,
				h,
				digest('review', [i, pr, approval, []]),
				d
			])
		).id;
	};
	const { inspect, publish, next } = gitPublisher(db, dir, runtime);
	await assert.rejects(inspect(base, hash('unknown')), /Missing Live policy/);
	await assert.rejects(publish('../main', base), /Invalid snapshot/);
	const exercised = new Set<boolean>();

	const assign = async (
		id: string,
		tip: string,
		m: string,
		submit: (jwt: string, body: unknown, env?: string, op?: string) => Promise<Response>
	) => {
		const identity = { snapshot: id, candidate: tip, manifest: m };
		const planToken = await sign(identity);
		const fetchPlan = () => submit(planToken, identity, 'live', 'plan');
		const queued = await one('select body from forge_outbox where key=$1', ['snapshot:' + id]);
		assert.deepEqual(queued.body, { kind: 'dispatch', snapshot: id });
		assert.equal((await fetchPlan()).status, 409);
		await assert.rejects(rows('select delivery.assign($1,$2)', [id, id]), /invalid assignment/);
		const dispatch = () =>
			dispatchSnapshot(db, id, async (input) => {
				assert.deepEqual(input, identity);
				return id;
			});
		assert.deepEqual((await Promise.all([dispatch(), dispatch()])).sort(), [false, true]);
		await assert.rejects(rows('select delivery.assign($1,$2)', [id, id]), /invalid assignment/);
		const stale = { ...identity, manifest: hash('stale') };
		assert.equal((await submit(await sign(stale), stale, 'live', 'plan')).status, 409);
		const response = await fetchPlan();
		assert.equal(response.status, 200);
		const assigned = (await response.json()) as SnapshotAssignment;
		assert.deepEqual(assigned.checks.map((g) => g.key).sort(), tasks.map((g) => g.key).sort());
		const first = assigned.checks.find((g) => g.key === tasks[0].key)!;
		const mount = join(dir, first.path);
		assert.deepEqual(Object.keys(assigned).sort(), ['checks', 'protectedCount']);
		assert.equal(assigned.protectedCount, checks.length);
		assert.deepEqual(
			assigned.checks
				.slice(0, assigned.protectedCount)
				.map((g) => g.key)
				.sort(),
			work.required
		);
		rmSync(mount);
		await assert.rejects(collect(dir, assigned, 2), /Missing source/);
		writeFileSync(mount, 'fake');
		await assert.rejects(collect(dir, assigned, 2), /Source mismatch/);
		git('restore', '--source=' + tip, '--worktree', '--', first.path);
		const readings = await collect(dir, assigned, 2);
		assert.equal(sourceHash(readFileSync(mount)), first.check.source);

		return { identity, planToken, assigned, readings };
	};
	const verifyCli = async (
		identity: Target,
		planToken: string,
		payload: Report,
		token: string,
		assigned: SnapshotAssignment,
		evidence: string,
		ok: boolean
	) => {
		const { snapshot: id, candidate: tip, manifest: m } = identity;
		const { readings } = payload;
		// Exercise the actual trusted job CLI across HTTP. Only the issuer and identity are fixtures.
		const secret = randomUUID();
		const server = Bun.serve({
			hostname: '127.0.0.1',
			port: 0,
			async fetch(req) {
				const url = new URL(req.url);
				if (url.pathname === '/token') {
					if (req.headers.get('authorization') !== 'Bearer ' + secret)
						return new Response(null, { status: 401 });
					const aud = url.searchParams.get('audience');
					if (aud === audience(identity)) return Response.json({ value: planToken });
					if (aud === audience(payload)) return Response.json({ value: token });
					return new Response(null, { status: 400 });
				}
				return snapshotResponse(req, true, () => db, keys);
			}
		});
		const cli = async (phase: string) => {
			const child = Bun.spawn(
				[process.execPath, '--no-env-file', join(import.meta.dir, 'runner.ts'), phase],
				{
					cwd: dir,
					env: {
						SNAPSHOT: id,
						CANDIDATE: tip,
						MANIFEST: m,
						MAIA_GATE_API: server.url.origin,
						ACTIONS_ID_TOKEN_REQUEST_URL: server.url.origin + '/token?test=1',
						ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret
					},
					stderr: 'pipe'
				}
			);
			const log = await new Response(child.stderr).text();
			return { code: await child.exited, log };
		};
		try {
			const planned = await cli('plan');
			assert.equal(planned.code, 0, planned.log);
			assert.deepEqual(JSON.parse(readFileSync(join(dir, 'checks.json'), 'utf8')), assigned);
			writeFileSync(join(evidence, 'readings.json'), JSON.stringify(readings));
			const sent = await cli('report');
			assert.equal(sent.code, ok ? 0 : 1, sent.log);
			if (!ok) assert.match(sent.log, /Snapshot failed/);
		} finally {
			await server.stop(true);
		}
	};
	const finish = async (id: string, tip: string, ok: boolean) => {
		const m = manifestOf(tip);
		writeFileSync(file, git('show', tip + ':shared.ts') + '\n');
		const evidence = join(dir, 'evidence');
		mkdirSync(evidence, { recursive: true });
		const archive = join(evidence, 'release.tar');
		writeFileSync(archive, releaseFixture(tip));
		const bundle = verifyArtifact(archive, tip);
		const submit = (jwt: string, body: unknown, env = 'live', op = 'report') =>
			snapshotResponse(
				new Request('https://localhost/ci/snapshot.' + op, {
					method: 'POST',
					headers: jwt ? { authorization: 'Bearer ' + jwt } : {},
					body: JSON.stringify(body)
				}),
				env === 'live',
				() => db,
				keys
			);

		const { identity, planToken, assigned, readings } = await assign(id, tip, m, submit);
		const refused = async (status: number, jwt: string, body: unknown = payload, env = 'live') =>
			assert.equal((await submit(jwt, body, env)).status, status);
		assert.throws(() => verdicts(work, readings.slice(1), id, m, bundle));
		assert.throws(() => verdicts(work, [...readings, readings[0]], id, m, bundle));
		const payload = { snapshot: id, candidate: tip, manifest: m, bundle, readings };
		const token = await sign(payload);
		await refused(404, token, payload, 'next');
		await refused(401, '');
		await refused(400, token, {});
		await refused(401, planToken, payload);
		await refused(401, token, { ...payload, bundle: hash('wrong') });
		await refused(401, token, { ...payload, readings: readings.slice(1) });
		await refused(409, await sign(payload, { sha: tip, workflow_sha: tip }));
		const duplicate = { ...payload, readings: [...readings, readings[0]] };
		await refused(400, await sign(duplicate), duplicate);
		const missing = { ...payload, readings: readings.slice(1) };
		await refused(400, await sign(missing), missing);
		await refused(409, await sign(payload, { run_attempt: '2' }));
		await refused(401, await sign(payload, { workflow_ref: 'wrong' }));
		let accepted: Record<string, boolean>;
		if (!exercised.has(ok)) {
			await verifyCli(identity, planToken, payload, token, assigned, evidence, ok);
			accepted = verdicts(work, readings, id, m, bundle).results;
			exercised.add(ok);
		} else {
			const responses = await Promise.all([submit(token, payload), submit(token, payload)]);

			assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
			accepted = (await responses.find((r) => r.ok)!.json()) as Record<string, boolean>;
			assert.equal(Object.values(accepted).every(Boolean), ok);
		}
		await refused(409, token);
		const stored = await one('select readings,verdicts from delivery.snapshot where id=$1', [id]);
		assert.deepEqual(stored.readings, readings);
		assert.deepEqual(stored.verdicts, accepted);
	};
	// Start at first admission, after fixture construction. Use the monotonic clock for elapsed
	// time and the database event clock for membership counts. Never extrapolate this burst.
	const { since } = await one('select clock_timestamp()::text as since');
	const admissionStart = performance.now();
	const ids = await Promise.all(heads.map((h) => admit(h)));
	assert.equal(new Set(ids).size, 65);
	const bad = await admit(other);
	await admit(change(66, 1), [bad]);
	const integrationStart = performance.now();
	const attempts = await Promise.all(Array.from({ length: 16 }, next));
	const leases = attempts.filter((j) => j !== null);
	assert.equal(leases.length, 1);
	let merged = 0;
	for (let job: Awaited<ReturnType<typeof next>> = leases[0]; job; job = await next()) {
		if (job.tip) {
			const parents: string[] = git(
				'rev-list',
				'--first-parent',
				'--reverse',
				'--format=%s',
				'--no-commit-header',
				base + '..' + job.tip
			).split('\n');
			assert.deepEqual(
				parents.slice(merged),
				job.members
					.filter((id) => !job.conflicts.includes(id))
					.map((id) => 'Integrate change ' + id)
			);
			await finish(job.id, job.tip, true);
			merged += job.members.length - job.conflicts.length;
		}
	}
	assert.equal(merged, 65);
	const integrated = performance.now();
	const firstRef = 'refs/heads/maia/snapshots/' + leases[0].id;
	const initial = git('ls-remote', 'origin', firstRef);
	assert.equal(initial, leases[0].tip + '\t' + firstRef);
	await assert.rejects(publish(leases[0].id, base), /Snapshot Git operation failed/);
	assert.equal(git('ls-remote', 'origin', firstRef), initial);
	console.log('Live policy and Git inventory verified. Bare remote refused snapshot replacement.');
	const state = async () => (await one('select verified from delivery.stream')).verified;
	const good = await state();
	assert.equal(
		git('show', good + ':shared.ts'),
		lines
			.map((l, i) => (i < 65 ? l.replace('= 0', '= 1') : l))
			.join('')
			.trim()
	);
	assert.equal((await one("select id from delivery.change where state='conflict'")).id, bad);
	assert.equal(
		(await one("select count(*)::int as n from delivery.change where state='ready'")).n,
		1
	);
	console.log(
		'65 independent edits to shared.ts verified, 1 conflict held, 1 dependent waiting, 16 competing selectors produced 1 lease'
	);
	const latestGreen = () =>
		one(
			"select id,candidate,artifact,manifest from delivery.snapshot where state='green' order by id desc limit 1"
		);
	const previous = await latestGreen();
	const stale = await one('select delivery.stage($1,$2,$3) as consent', [
		previous.id,
		previous.artifact,
		hash('first stage')
	]);
	assert.equal((await one('select jsonb_array_length(members) as n from delivery.pending')).n, 65);
	// An abandoned job cannot overwrite a later result. A red group is isolated by subdivision.
	const head = change(70, 1);
	const recovered = await admit(head);
	const abandoned = await next();
	assert(abandoned?.tip);
	let starts = 0;
	const lost = async () => {
		starts++;
		throw Error('response lost');
	};
	await assert.rejects(dispatchSnapshot(db, abandoned.id, lost), /response lost/);
	assert.equal(await dispatchSnapshot(db, abandoned.id, lost), false);
	assert.equal(starts, 1);
	await rows("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
		abandoned.id
	]);
	await assert.rejects(
		rows("select delivery.compose($1,'{}',$2,$3,'{}')", [
			abandoned.id,
			abandoned.tip,
			manifestOf(abandoned.tip)
		])
	);
	const failing = await admit(change(67, 1));
	const sibling = await admit(change(69, 1));
	let split = false;
	for (let i = 0; i < 4; i++) {
		const j = await next();
		assert(j?.tip);
		const { tip } = j;
		const prior = await state();
		const pass = !j.members.includes(failing);
		if (j.members.length > 1) split = true;
		await finish(j.id, tip, pass);
		if (!pass) assert.equal(await state(), prior);
	}
	assert(split);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [sibling])).state,
		'verified'
	);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [failing])).state,
		'failed'
	);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [recovered])).state,
		'verified'
	);
	console.log(
		'Expired lease recovered, red batch split, failing member held, healthy sibling verified'
	);
	assert.equal(exercised.size, 2);
	console.log(
		'Trusted plan and report commands passed over loopback HTTP for green and red snapshots'
	);
	const latest = await latestGreen();
	const { id, candidate, artifact } = latest;
	const stage = (bundle: string) =>
		one('select delivery.stage($1,$2,$3) as consent', [id, bundle, hash('stage')]);
	const authorize = (digest: string) =>
		rows('select delivery.authorize($1,$2,$3)', [id, digest, hash('fixture receipt')]);
	const observe = (tip: string) =>
		rows('select delivery.observe($1,$2,$3,$4)', [id, tip, artifact, hash('health')]);
	const count = async (phase: string) =>
		(await one('select count(*)::int as n from delivery.board where phase=$1', [phase])).n;
	assert.equal(await count('ready to sign'), 0);
	await assert.rejects(
		rows('select delivery.stage($1,$2,$3)', [previous.id, previous.artifact, hash('first stage')]),
		/stale stage/
	);
	await assert.rejects(
		rows('select delivery.authorize($1,$2,$3)', [previous.id, stale.consent, hash('obsolete')]),
		/stale release/
	);
	await assert.rejects(stage(hash('wrong artifact')));
	const bundleHash = hash('bundle'),
		site = hash('manifest');
	const staged = {
		snapshot: id,
		candidate,
		manifest: latest.manifest,
		artifact,
		verifier: id,
		details: {
			bundle: bundleHash,
			site,
			health: digest('deployment', [id, candidate, artifact, 'next', bundleHash, site])
		}
	};
	const identity = {
		workflow_ref: stageWorkflow,
		environment: 'next',
		sub: 'repo:' + CI_REPOSITORY + ':environment:next',
		run_id: '991'
	};
	const submitStage = async (jwt: string) =>
		snapshotResponse(
			new Request('https://localhost/ci/snapshot.stage', {
				method: 'POST',
				headers: { authorization: 'Bearer ' + jwt },
				body: JSON.stringify(staged)
			}),
			true,
			() => db,
			keys,
			{
				pulls: async (numbers, include) => {
					assert.equal(include, true);
					batches.push(numbers.length);
					return Object.fromEntries(
						numbers.map((pr) => [
							pr,
							{
								conflict: false,
								review: false,
								queued: false,
								checks: [],
								approved: approvals.get(pr)
							}
						])
					);
				}
			}
		);
	assert.equal((await submitStage(await sign(staged))).status, 401);
	assert.equal((await submitStage(await sign(staged, { ...identity, run_id: id }))).status, 401);
	assert.equal(
		(await submitStage(await sign(staged, { ...identity, environment: 'other' }))).status,
		401
	);
	const stageJwt = await sign(staged, identity);
	const stageStart = performance.now();
	const response = await submitStage(stageJwt);
	const stagedAt = performance.now();
	assert.equal(response.status, 200);
	assert.equal((await submitStage(stageJwt)).status, 409);
	const receipt = ((await response.json()) as { receipt: string }).receipt;
	const { consent } = await one('select consent from delivery.pending where staged=$1', [receipt]);
	assert.deepEqual(batches, [20, 20, 20, 7]);
	assert.equal(await count('ready to sign'), 67);
	const { members } = await one('select members from delivery.pending');
	assert.deepEqual(
		members.map((m: { id: string }) => m.id).sort(),
		[...ids, recovered, sibling].sort()
	);
	// Even a change to an earlier batch's review invalidates consent.
	const original = await one('select review from delivery.change where id=$1', [ids[0]]);
	await rows('update delivery.change set review=$2 where id=$1', [ids[0], hash('changed review')]);
	await assert.rejects(authorize(consent), /stage evidence changed/);
	await rows('update delivery.change set review=$2 where id=$1', [ids[0], original.review]);
	await assert.rejects(observe(candidate));
	await assert.rejects(authorize(hash('wrong consent')));
	const approvalStart = performance.now();
	await authorize(consent);
	const approvedAt = performance.now();
	await assert.rejects(authorize(consent));
	await assert.rejects(observe(base));
	await assert.rejects(
		rows('select delivery.observe($1,$2,$3,$4)', [
			previous.id,
			previous.candidate,
			previous.artifact,
			hash('health')
		]),
		/unexpected deployment/
	);
	await assert.rejects(
		rows('select delivery.observe($1,$2,$3,$4)', [
			id,
			candidate,
			previous.artifact,
			hash('health')
		]),
		/unexpected deployment/
	);
	assert.equal(await count('deploying'), 67);
	const observationStart = performance.now();
	await observe(candidate);
	const observedAt = performance.now();
	await assert.rejects(observe(candidate), /unexpected deployment/);
	await assert.rejects(stage(artifact), /stale stage/);
	assert.equal(
		(await one('select delivery.members_through($1) as remaining', [id])).remaining,
		null
	);
	assert.equal(await count('live'), 67);
	assert.equal(await count('building'), 3);
	console.log(
		'Consent covered 67 changes across batches. Stale stages, altered reviews, replay and mismatched deployment refused.'
	);

	const totals = await one('select * from delivery.rates($1,clock_timestamp())', [since]);
	assert.equal(totals.admitted, 70);
	assert.equal(totals.verified, merged + 2);
	assert.equal(totals.observed, members.length);
	assert.equal(totals.releases, 1);
	const elapsed = observedAt - admissionStart;
	console.log(
		JSON.stringify({
			scope:
				'Disposable PostgreSQL, local Git and loopback verifier. Fixture reviews, gates, archive, receipt and health. No hosted CI, human passkey or deployment.',
			totals,
			initialVerified: merged,
			wallMs: {
				initialAdmissions: integrationStart - admissionStart,
				initialIntegrationAndVerification: integrated - integrationStart,
				cumulativeStageAndReview: stagedAt - stageStart,
				fixtureApproval: approvedAt - approvalStart,
				fixtureObservation: observedAt - observationStart,
				firstAdmissionThroughObservationIncludingRecoveryAndNegativeControls: elapsed
			},
			localBurstReached60WithinOneHour: totals.observed >= 60 && elapsed <= 3600000
		})
	);

	await admit(change(0, 3));
	const empty = await next();
	assert(empty && !empty.tip && empty.conflicts.length === 1);
	assert.equal(
		await one('select key from forge_outbox where key=$1', ['snapshot:' + empty.id]),
		undefined
	);
	await admit(change(85, 1));
	// An inventory error ends only the current composition lease. No ten-minute wait.
	await assert.rejects(
		composeNext(
			db,
			dir,
			async () => {
				throw Error('inventory unavailable');
			},
			publish
		),
		/inventory unavailable/
	);
	assert.equal(
		(
			await one(
				'select deadline<=clock_timestamp() as expired from delivery.snapshot j join delivery.stream s on j.id=s.active'
			)
		).expired,
		true
	);
	await assert.rejects(
		composeNext(db, dir, inspect, async (id, tip) => {
			await assert.rejects(
				rows("select delivery.compose($1,'{99999}',$2,$3,'{}')", [id, tip, manifestOf(tip)]),
				/invalid conflicts/
			);
			await rows("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
				id
			]);
			const renewed = await next();
			assert(renewed?.tip && renewed.id !== id);
			assert.equal(
				await one('select key from forge_outbox where key=$1', ['snapshot:' + id]),
				undefined
			);
			return publish(id, tip);
		}),
		/stale snapshot/
	);
	console.log('Conflict-only batch skipped publication and stale publication could not dispatch');
} finally {
	await db.end();
	if (started) run('pg_ctl', '-D', 'data', '-m', 'fast', 'stop');
	rmSync(dir, { recursive: true, force: true });
}
