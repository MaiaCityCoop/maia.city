// I-467: the five database objects of the delivery, old text against new text, on a throwaway
// database. The way back is the exact earlier text and is run for real.
import { beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { liveRelease } from './helpers/live-release';

const FILE = '20261214180000_checks_travel.sql';
const forward = readFileSync('db/migrations/env/' + FILE, 'utf8');
const back = readFileSync('delivery/way-back/' + FILE, 'utf8');
const original = readFileSync('db/migrations/env/20261213031822_delivery.sql', 'utf8');
const live = liveRelease('checks-travel-sql');
const { sql, activate, start, ctx } = live;
const other = '7'.repeat(64);
const otherKey = '8'.repeat(64);
const receipt = '9'.repeat(64);

beforeEach(async () => {
	await sql('truncate delivery.change,delivery.snapshot,delivery.policy,delivery.stream cascade');
	await sql('delete from forge_outbox');
	await ctx.db.pool.query(forward);
	await sql(
		"insert into schema_migrations(scope,version) values('env',$1) on conflict do nothing",
		[FILE]
	);
	await activate();
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [other, otherKey]);
});
type Job = Awaited<ReturnType<typeof start>>;
const force = async () => (await sql('select policy from delivery.stream'))[0].policy;
const signable = async () =>
	(await sql('select snapshot::text from delivery.pending')).map((r) => r.snapshot);
const consent = async ({ snapshot }: Job) =>
	(await sql('select consent from delivery.release where snapshot=$1', [snapshot]))[0].consent;
const authorize = async (job: Job, signature = receipt, approved?: string) =>
	sql('select delivery.authorize($1,$2,$3)', [
		job.snapshot,
		approved ?? (await consent(job)),
		signature
	]);
/** The snapshot brings its own set, as composition records it. */
const carries = ({ snapshot }: Job, policy = other) =>
	sql('update delivery.snapshot set policy=$2 where id=$1', [snapshot, policy]);

test('the way back is the earlier text, word for word', () => {
	const words = (s: string) =>
		s
			.replace(/^--.*\n/gm, '')
			.split(/\s+/)
			.join(' ');
	const [text, ledger] = back.split('-- The ledger');
	const objects = text.split(/^(?=create or replace )/m).slice(1);
	expect(ledger).toContain(`version='${FILE}'`);
	expect(objects).toHaveLength(5);
	for (const o of objects)
		expect(words(original)).toContain(words(o).trim().replace('create or replace', 'create'));
	const named = (s: string) =>
		[...s.matchAll(/^create or replace \w+ (delivery\.\w+)/gm)].map((m) => m[1]);
	expect(named(forward)).toEqual(named(back));
	expect(forward.replace(/^--.*\n/gm, '').split(/^create or replace /m)).toHaveLength(6);
});

/** One whole delivery without a changed check, with everything the database answered. */
async function delivery() {
	const answers: unknown[] = [];
	const ask = async (what: () => Promise<unknown>) =>
		answers.push(
			await what().then(
				(v) => JSON.stringify(v),
				(e: Error) => e.message
			)
		);
	const red = await start('b');
	await ask(() => red.finish({ [live.key]: false }));
	const job = await start('c');
	await ask(() => job.finish({}));
	await ask(() => job.finish());
	await ask(() => job.stage('0'.repeat(64)));
	await job.attest();
	await ask(() => job.observe());
	await ask(() => authorize(job, receipt, '0'.repeat(64)));
	await ask(() => authorize(job));
	await ask(() => authorize(job));
	await ask(() => job.observe('d'.repeat(40)));
	await ask(() => job.observe());
	await ask(() => job.observe());
	answers.push(await force(), await job.phase(), await signable());
	return answers;
}
test('a delivery without changed checks is answered the same by the old and the new text', async () => {
	const now = await delivery();
	await sql('truncate delivery.change,delivery.snapshot,delivery.policy,delivery.stream cascade');
	await sql('delete from forge_outbox');
	await ctx.db.pool.query(back);
	await activate();
	expect(await delivery()).toEqual(now);
	expect(now).toContain('live');
});

test('a snapshot is judged by its own set, which is in force only once the release is observed', async () => {
	const job = await start('c');
	await carries(job);
	await expect(job.finish({ [live.key]: true })).rejects.toThrow('unexpected verdicts');
	await job.finish({ [otherKey]: true });
	expect(await force()).toBe(live.policy);
	await job.attest({ policy: other });
	await authorize(job);
	// A crash here leaves the old set in force; the observation can still come.
	expect(await force()).toBe(live.policy);
	await expect(job.observe('d'.repeat(40))).rejects.toThrow('unexpected deployment');
	expect(await force()).toBe(live.policy);
	await job.observe();
	expect(await force()).toBe(other);
});

test('the earlier text refuses exactly that snapshot', async () => {
	await ctx.db.pool.query(back);
	const job = await start('c');
	await carries(job);
	await expect(job.finish({ [otherKey]: true })).rejects.toThrow();
});

test('a set, proof, member or consent changed after staging is refused', async () => {
	const job = await start('c');
	await job.finish();
	await job.attest();
	const approved = await consent(job);
	const attempts: [string, string, string][] = [
		['policy', other, live.policy],
		['proof', receipt, live.policy],
		['artifact', receipt, job.artifact]
	];
	for (const [column, wrong, right] of attempts) {
		const put = (v: string) =>
			sql(`update delivery.snapshot set ${column}=$2 where id=$1`, [job.snapshot, v]);
		await put(wrong);
		await expect(authorize(job, receipt, approved)).rejects.toThrow('consent mismatch');
		await put(right);
	}
	await sql('update delivery.release set consent=$1', [other]);
	await expect(authorize(job, receipt, other)).rejects.toThrow('consent mismatch');
	await expect(authorize(job, receipt, approved)).rejects.toThrow('consent mismatch');
	await sql('update delivery.release set consent=$1', [approved]);
	const review = (v: string) => sql('update delivery.change set review=$1', [v]);
	const [{ review: kept }] = await sql('select review from delivery.change');
	await review(other);
	await expect(authorize(job, receipt, approved)).rejects.toThrow('consent mismatch');
	await review(kept);
	await authorize(job, receipt, approved);
	await review(other);
	await expect(job.observe()).rejects.toThrow('unexpected deployment');
	expect(await force()).toBe(live.policy);
});

test('S-8 and S-9: what was proven on next stays signable until a newer one is proven there', async () => {
	const s8 = await start('c');
	await s8.finish();
	await s8.attest();
	const s9 = await start('d');
	expect(await signable()).toEqual([s8.snapshot]);
	await s9.finish();
	expect(await signable()).toEqual([s8.snapshot]);
	// Only the newest verified tip goes to next.
	await expect(s8.stage()).rejects.toThrow('stale stage');
	await ctx.db.pool.query(back);
	expect(await signable()).toEqual([]); // as it happened on 2026-12-14
	await ctx.db.pool.query(forward);
	await s9.attest();
	expect(await signable()).toEqual([s9.snapshot]);
	await expect(authorize(s8)).rejects.toThrow('stale release');
});

test('a signed release is alone, carries only its own members, and the newer one follows it', async () => {
	const s8 = await start('c');
	await s8.finish();
	await s8.attest();
	const s9 = await start('d');
	await s9.finish();
	const both = await Promise.allSettled([authorize(s8), authorize(s8, '6'.repeat(64))]);
	expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
	expect(await signable()).toEqual([]);
	await expect(s9.stage()).rejects.toThrow('stale stage');
	await s8.observe();
	expect([await s8.phase(), await s9.phase()]).toEqual(['live', 'verifying']);
	await s9.attest();
	expect(await signable()).toEqual([s9.snapshot]);
	const [{ members }] = await sql('select members from delivery.release where snapshot=$1', [
		s9.snapshot
	]);
	expect(members.map((m: { intent: string }) => m.intent)).toEqual([s9.id]);
});

test('a result for another base or manifest is refused', async () => {
	const job = await start('c');
	const rejected = async (change: string, wrong: string, undo: string, right: string) => {
		await sql(change, [wrong]);
		await expect(job.finish()).rejects.toThrow();
		await sql(undo, [right]);
	};
	const base = 'update delivery.stream set verified=$1';
	await rejected(base, 'e'.repeat(40), base, 'a'.repeat(40));
	const manifest = 'update delivery.snapshot set manifest=$1';
	await rejected(manifest, other, manifest, live.manifest);
	await job.finish();
});

test('the same commit verified twice goes to next only as the newer snapshot', async () => {
	const older = await start('c');
	await older.finish();
	const newer = await start('d');
	await newer.finish();
	await sql('update delivery.snapshot set candidate=$1', [older.candidate]);
	await sql('update delivery.stream set verified=$1', [older.candidate]);
	expect(await sql('select id::text from delivery.stageable')).toEqual([{ id: newer.snapshot }]);
});

test('nothing is signable beside a signed release, even if a newer stage was recorded', async () => {
	const s8 = await start('c');
	await s8.finish();
	await s8.attest();
	const s9 = await start('d');
	await s9.finish();
	await authorize(s8);
	await sql(
		`insert into delivery.release(snapshot,staged,consent,members)
 values($1,$2,$2,delivery.members_through($1))`,
		[s9.snapshot, other]
	);
	expect(await signable()).toEqual([]);
	await expect(authorize(s9, '6'.repeat(64), other)).rejects.toThrow('stale release');
});

test('after the way back the ledger lets a later release apply the change again', async () => {
	const applied = () =>
		sql("select version from schema_migrations where scope='env' and version=$1", [FILE]);
	expect(await applied()).toHaveLength(1);
	await ctx.db.pool.query(back);
	expect(await applied()).toEqual([]);
	const { migrate } = await import('../api/migrations');
	const done: string[] = [];
	await migrate(ctx.db.pool, { accounts: false, seed: false, log: (m) => done.push(m) });
	expect(done).toEqual(['applied env/' + FILE]);
	expect(await applied()).toHaveLength(1);
});
