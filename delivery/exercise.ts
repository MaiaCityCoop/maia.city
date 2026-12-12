// Run against a new disposable PostgreSQL cluster on a private Unix socket only.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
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
	const base = commit(lines);
	const change = (n: number, v: number) =>
		commit(
			lines.map((l, i) => (i === n ? l.replace('= 0', '= ' + v) : l)),
			base
		);
	const heads = Array.from({ length: 65 }, (_, n) => change(n, 1));
	const other = change(0, 2);
	await rows("insert into delivery.policy values($1,array['security@1','tests@2'])", [
		hash('policy')
	]);
	await rows('insert into delivery.stream(verified,policy) values($1,$2)', [base, hash('policy')]);
	const admit = async (h: string, d: string[] = [], i = randomUUID()) =>
		(await one('select delivery.admit($1,$2,$3,$4) as id', [i, h, hash(h), d])).id;
	const take = async () => one('select * from delivery.take()');
	const report = async (id: string, bad: string[], tip: string | null) =>
		rows('select delivery.compose($1,$2,$3,$4)', [id, bad, tip, tip ? hash(tip) : null]);
	const finish = async (id: string, tip: string, ok: boolean, m = hash(tip)) =>
		rows('select delivery.finish($1,$2,$3,$4,$5,$6)', [
			id,
			tip,
			m,
			hash('fixture proof'),
			hash('fixture artifact'),
			JSON.stringify({ 'security@1': true, 'tests@2': ok })
		]);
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
			for (const wrong of [
				{},
				{ 'tests@2': true },
				{ 'security@1': null, 'tests@2': true },
				{ 'security@1': true, 'tests@1': true }
			]) {
				await assert.rejects(
					rows('select delivery.finish($1,$2,$3,$4,$5,$6)', [
						job.id,
						tip,
						hash(tip),
						hash('proof'),
						hash('build'),
						JSON.stringify(wrong)
					]),
					/incomplete or unexpected/
				);
			}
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
	const red = await admit(change(67, 1));

	const abandoned = await take();
	await rows("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
		abandoned.id
	]);
	await assert.rejects(report(abandoned.id, [], heads[0]));
	const green = await admit(change(68, 1));
	const sibling = await admit(change(69, 1));
	let split = false;
	for (let i = 0; i < 4; i++) {
		const j = await take();
		const batch = await rows('select id,head from delivery.change where id=any($1)', [j.members]);
		const { tip } = compose(dir, j.base, batch);
		assert(tip);
		await report(j.id, [], tip);
		const prior = await state();
		const pass = !j.members.includes(red) && j.members.length === 1;
		if (j.members.length > 1) split = true;
		await finish(j.id, tip, pass);
		if (!pass) assert.equal(await state(), prior);
	}
	assert(split);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [sibling])).state,
		'verified'
	);
	assert.equal((await one('select state from delivery.change where id=$1', [red])).state, 'failed');
	assert.equal(
		(await one('select state from delivery.change where id=$1', [green])).state,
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
