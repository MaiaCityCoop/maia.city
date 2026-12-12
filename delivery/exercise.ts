// Run against a new disposable PostgreSQL cluster on a private Unix socket only.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { collect, plan, sourceHash, verdicts, bind, testFile, manifest } from './verify';
import { generateKeyPair, SignJWT } from 'jose';
import { CI_ISSUER, CI_REPOSITORY } from '../api/ci';
import { audience, register, receive, workflow, type Report } from './receipt';
import { compose } from './compose';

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
	await db.query(readFileSync(new URL('./live.sql', import.meta.url), 'utf8'));
	git('init', '-q');
	git('config', 'user.name', 'Local fixture');
	git('config', 'user.email', 'fixture@example.invalid');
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
	const locations = new Map(tasks.map((g, i) => [g.mount, inventory[i].path]));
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
	await assert.rejects(collect(dir, checks, new Map([[tasks[0].mount, inventory[1].path]]), 1));
	const inputs = {
		dependencies: hash('dependencies'),
		toolchain: hash(Bun.version),
		runner: hash('runner'),
		environment: hash('local')
	};
	const manifestOf = (tip: string) =>
		manifest(work, { ...inputs, tree: hash(git('rev-parse', tip + '^{tree}')) });
	const base = commit(lines);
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
	const sign = (payload: Report, changes: Record<string, string> = {}) =>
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
	await rows('insert into delivery.stream(verified,policy) values($1,$2)', [base, work.policy]);
	const admit = async (h: string, d: string[] = [], i = randomUUID()) =>
		(await one('select delivery.admit($1,$2,$3,$4) as id', [i, h, hash(h), d])).id;
	const take = async () => one('select * from delivery.take()');
	const report = async (id: string, bad: string[], tip: string | null) =>
		rows('select delivery.compose($1,$2,$3,$4,$5)', [
			id,
			bad,
			tip,
			tip ? manifestOf(tip) : null,
			work.candidate.map((c) => c.key)
		]);
	const finish = async (id: string, tip: string, ok: boolean, m = manifestOf(tip)) => {
		writeFileSync(file, git('show', tip + ':shared.ts') + '\n');
		const bundle = hash(git('show', tip + ':shared.ts'));
		const readings = await collect(dir, [...work.protected, ...work.candidate], locations, 2);
		assert.throws(() => verdicts(work, readings.slice(1), id, m, bundle));
		assert.throws(() => verdicts(work, [...readings, readings[0]], id, m, bundle));
		const payload = { snapshot: id, candidate: tip, manifest: m, bundle, readings };
		const token = await sign(payload);
		const submit = (jwt: string, body: unknown = payload) => receive(db, jwt, body, keys);
		const assign = () =>
			rows('select delivery.assign($1,$2,$3,$4,$5,$6)', [id, tip, m, id, '1', runner]);
		await assert.rejects(submit(token), /stale/);
		await assign();
		await assert.rejects(assign(), /invalid assignment/);
		await assert.rejects(submit(token, { ...payload, bundle: hash('wrong') }));
		await assert.rejects(submit(token, { ...payload, readings: readings.slice(1) }));
		await assert.rejects(submit(await sign(payload, { sha: tip, workflow_sha: tip })), /stale/);
		const duplicate = { ...payload, readings: [...readings.slice(1), readings[1]] };
		await assert.rejects(submit(await sign(duplicate), duplicate), /Wrong measurement set/);
		const missing = { ...payload, readings: readings.slice(1) };
		await assert.rejects(submit(await sign(missing), missing), /Wrong measurement set/);
		await assert.rejects(submit(await sign(payload, { run_attempt: '2' })), /stale/);
		await assert.rejects(submit(await sign(payload, { workflow_ref: 'wrong' })), /Untrusted/);
		const responses = await Promise.allSettled([submit(token), submit(token)]);
		const accepted = responses.filter((r) => r.status === 'fulfilled');
		assert.equal(accepted.length, 1, JSON.stringify(responses));
		assert.equal(Object.values(accepted[0].value).every(Boolean), ok);
		await assert.rejects(submit(token), /stale/);
		const stored = await one('select readings,verdicts from delivery.snapshot where id=$1', [id]);
		assert.deepEqual(stored.readings, readings);
		assert.deepEqual(stored.verdicts, accepted[0].value);
	};
	const ids = await Promise.all(heads.map((h) => admit(h)));
	assert.equal(new Set(ids).size, 65);
	const bad = await admit(other);
	await admit(change(66, 1), [bad]);
	const attempts = await Promise.all(Array.from({ length: 16 }, take));
	const leases = attempts.filter((j) => j.id);
	assert.equal(leases.length, 1);
	let job = leases[0],
		merged = 0;
	while (job.id) {
		const members = await rows(
			'select id,head from delivery.change where id=any($1) order by array_position($1,id)',
			[job.members]
		);
		const { tip, conflicts } = compose(dir, job.base, members);
		await assert.rejects(report(job.id, ['99999'], tip));
		await report(job.id, conflicts, tip);
		if (tip) {
			await assert.rejects(finish(job.id, tip, true, hash('stale')));
			await finish(job.id, tip, true);
			await assert.rejects(finish(job.id, tip, true));
			merged += members.length - conflicts.length;
		}
		job = await take();
	}
	assert.equal(merged, 65);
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
	// An abandoned job cannot overwrite a later result. A red group is isolated by subdivision.
	const recovered = await admit(change(70, 1));

	const abandoned = await take();
	await rows("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
		abandoned.id
	]);
	await assert.rejects(report(abandoned.id, [], heads[0]));
	const failing = await admit(change(67, 1));
	const sibling = await admit(change(69, 1));
	let split = false;
	for (let i = 0; i < 4; i++) {
		const j = await take();
		const batch = await rows('select id,head from delivery.change where id=any($1)', [j.members]);
		const { tip } = compose(dir, j.base, batch);
		assert(tip);
		await report(j.id, [], tip);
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
	const latest = await one(
		"select id,candidate,artifact from delivery.snapshot where state='green' order by id desc limit 1"
	);
	const { id, candidate, artifact } = latest;
	const stage = (bundle: string) =>
		one('select delivery.stage($1,$2,$3) as consent', [id, bundle, hash('stage')]);
	const authorize = (digest: string) =>
		rows('select delivery.authorize($1,$2,$3)', [id, digest, hash('fixture receipt')]);
	const observe = (tip: string) =>
		rows('select delivery.observe($1,$2,$3,$4)', [id, tip, artifact, hash('health')]);
	const count = async (phase: string) =>
		(await one('select count(*)::int as n from delivery.board where phase=$1', [phase])).n;
	await assert.rejects(stage(hash('wrong artifact')));
	const { consent } = await stage(artifact);
	assert.equal(await count('ready to sign'), 67);
	await assert.rejects(observe(candidate));
	await assert.rejects(authorize(hash('wrong consent')));
	await authorize(consent);
	await assert.rejects(authorize(consent));
	await assert.rejects(observe(base));
	assert.equal(await count('deploying'), 67);
	await observe(candidate);
	assert.equal(await count('live'), 67);
	assert.equal(await count('building'), 3);
	console.log(
		'Fixture stage, consent, deployment and board agreed on 67 included changes. Replays and mismatches refused.'
	);
} finally {
	await db.end();
	if (started) run('pg_ctl', '-D', 'data', '-m', 'fast', 'stop');
	rmSync(dir, { recursive: true, force: true });
}
