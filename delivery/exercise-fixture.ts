import { testFile } from './verify';
// Run against a new disposable PostgreSQL cluster on a private Unix socket only.
import { once } from 'node:events';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { collect } from './verify';
import { plan, sourceHash, bind, manifest, digest } from '../api/gates/snapshot';
import { generateKeyPair, SignJWT } from 'jose';
import { CI_ISSUER, CI_REPOSITORY } from '../api/ci';
import {
	audience,
	register,
	snapshotResponse,
	workflow,
	type StageReport,
	type Target,
	type Report
} from '../api/ops/snapshot';
import { gitPublisher } from './publish';
import { scannerTree } from '../test/helpers/scanner-tree';

export const hash = (x: string) => createHash('sha256').update(x).digest('hex');

type Git = (...args: string[]) => string;
async function testInventory(dir: string, git: Git) {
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

	return { work, tasks, checks };
}

async function repository(dir: string, git: Git) {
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

	const { work, tasks, checks } = await testInventory(dir, git);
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

	return { file, lines, work, tasks, checks, base, runtime, manifestOf, heads, other, change };
}

async function issuer(runner: string) {
	const { publicKey, privateKey } = await generateKeyPair('RS256');
	const keys = async () => publicKey;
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

	return { keys, sign };
}

async function migrate(db: pg.Pool) {
	await db.query(`create table intent(id uuid primary key, pr_number serial, branch text);
 create unique index intent_pr_unique on intent(pr_number) where pr_number is not null;
 create table claim(intent_id uuid primary key,holder text,expires_at timestamptz);
 create table intent_need(intent_id uuid,need_id uuid,level text)`);
	await db.query(
		readFileSync(
			new URL('../db/migrations/env/20261209232522_forge_outbox.sql', import.meta.url),
			'utf8'
		)
	);
	await db.query(
		'alter table forge_outbox add column adapter text, add column task text, add column parked_at timestamptz'
	);
	for (const file of [
		'20261212190447_delivery.sql',
		'20261212191500_delivery_consent.sql',
		'20261212193400_delivery_sign.sql',
		'20261212195000_delivery_fence.sql',
		'20261212215500_delivery_policy.sql',
		'20261212220800_delivery_membership.sql',
		'20261212232200_delivery_rates.sql',
		'20261213002100_delivery_reapproval.sql',
		'20261213002200_delivery_pr_fence.sql',
		'20261213002300_delivery_review.sql',
		'20261213005440_delivery_pr_chain.sql',
		'20261213010014_delivery_pr_history.sql',
		'20261213011119_delivery_pr_pending.sql',
		'20261213015400_delivery_claims.sql'
	]) {
		await db.query(readFileSync(new URL('../db/migrations/env/' + file, import.meta.url), 'utf8'));
	}
}

// A contender starts before the replacement commits. The unique index blocks
// it, then the ownership trigger must see the newly committed PR history.
async function racePrLink(db: pg.Pool) {
	const owner = randomUUID();
	await db.query('insert into intent(id,pr_number) values($1,90001)', [owner]);
	const writer = await db.connect();
	const rival = await db.connect();
	try {
		const [{ pid }] = (await rival.query('select pg_backend_pid() as pid')).rows;
		await writer.query('begin');
		await writer.query(
			`insert into delivery.change(intent,head,review,admitted_review_id,review_epoch,refreshed_review,pr_chain)
 values ($1,repeat('a',40),repeat('1',64),'original',1,repeat('2',64),array[90001,90002])`,
			[owner]
		);
		await writer.query('update intent set pr_number=90002 where id=$1', [owner]);
		const result = rival
			.query('insert into intent(id,pr_number) values($1,90001)', [randomUUID()])
			.then(
				() => null,
				(e: Error) => e.message
			);
		const until = performance.now() + 5000;
		while (
			!(await writer.query('select 1 where pg_backend_pid()=any(pg_blocking_pids($1))', [pid]))
				.rowCount
		)
			assert(performance.now() < until, 'Rival never waited for the original PR');
		await writer.query('commit');
		assert.equal(await result, 'PR belongs to another intent');
		await writer.query('delete from delivery.change where intent=$1', [owner]);
		await writer.query('delete from intent where id=$1', [owner]);
		console.log('Concurrent relink refused after committed PR replacement.');
	} finally {
		writer.release(true);
		rival.release(true);
	}
}

async function seed(db: pg.Pool, dir: string, git: Git) {
	const rows = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows;
	const one = async (sql: string, p: unknown[] = []) => (await rows(sql, p))[0];

	await migrate(db);
	await racePrLink(db);
	const repo = await repository(dir, git);
	const { work, base, runtime } = repo;
	await assert.rejects(
		register(db, { ...work, required: [...work.required, work.required[0]] }),
		/Invalid registry/
	);
	await register(db, work);
	await register(db, work);
	await rows('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [
		base,
		work.policy
	]);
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

	const { keys, sign } = await issuer(base);
	const submit = (jwt: string, body: unknown, env = 'live', op = 'report') =>
		snapshotResponse(
			new Request('https://localhost/ci/snapshot.' + op, {
				method: 'POST',
				headers: jwt ? { authorization: 'Bearer ' + jwt } : {},
				body: JSON.stringify(body)
			}),
			env === 'live',
			() => db,
			keys,
			op === 'stage'
				? {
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
				: undefined
		);
	return { ...repo, rows, one, batches, admit, inspect, publish, next, keys, sign, submit };
}

export type Exercise = Awaited<ReturnType<typeof exerciseFixture>>;

export async function exerciseFixture() {
	const dir = mkdtempSync(join(tmpdir(), 'maia-integration-'));
	const db = new pg.Pool({ host: dir, port: 54839, database: 'postgres', max: 72 });
	// Pool.end removes idle clients before their socket close callbacks run.
	const closed: Promise<unknown>[] = [];
	db.on('connect', (client) => {
		closed.push(once(client, 'end'));
	});
	const run = (bin: string, ...args: string[]) =>
		execFileSync(bin, args, { cwd: dir, encoding: 'utf8' }).trim();
	const git = (...args: string[]) => run('git', ...args);
	let started = false;

	async function close() {
		try {
			await db.end();
			await Promise.all(closed);
		} finally {
			if (started) run('pg_ctl', '-D', 'data', '-m', 'fast', 'stop');
			rmSync(dir, { recursive: true, force: true });
		}
	}
	try {
		run('initdb', '-A', 'trust', '-D', 'data', '--no-locale', '-E', 'UTF8');
		run('pg_ctl', '-D', 'data', '-o', `-k ${dir} -h '' -p 54839`, '-l', 'log', 'start');
		started = true;

		return { dir, db, git, close, ...(await seed(db, dir, git)) };
	} catch (error) {
		await close();
		throw error;
	}
}
