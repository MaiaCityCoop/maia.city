import { beforeAll, expect, test } from 'bun:test';
import { throughputLines } from '../src/lib/throughput';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';
import { jobTime } from '../api/forge-pipeline';
import type { RunTime } from '../api/forge';

const { provide, run, sql } = useLocal('gate-throughput');
const H = 3600000;
const iso = (ms: number) => new Date(ms).toISOString();
beforeAll(() => provide('forge', null));

test('every ceiling with its use, from the outbox; the nearest is named', async () => {
	const now = Date.now();
	const at = (minAgo: number) => iso(now - minAgo * 60_000);
	// Prior fire rows must not create active ceilings. 45 GitHub writes within one minute and two
	// writes GitHub refused at least once.
	for (let i = 0; i < 12; i++)
		await sql(
			`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at, created_at)
			 VALUES ($1, 'fire', 'claudeTasks', '{}'::jsonb, $2, $2)`,
			[`fire:${i}`, at(10 + i)]
		);
	for (let i = 0; i < 45; i++)
		await sql(
			`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at, created_at, attempts)
			 VALUES ($1, 'check', 'github', '{}'::jsonb, $2, $2, $3)`,
			[`check:${i}`, iso(now - 5 * 60_000 + i * 100), i < 2 ? 1 : 0]
		);
	const m = await run('harness.metrics', { from: iso(now - H), to: iso(now + 1000) });
	const c = (name: string) => m.ceilings.find((x: any) => x.name === name);
	expect(m.ceilings.map((x: { name: string }) => x.name)).toEqual([
		'github_writes_per_minute',
		'github_writes_per_hour',
		'actions_at_once',
		'neon_schedule_missed'
	]);
	expect(c('github_writes_per_minute')).toMatchObject({ used: 45, limit: 60, use: 0.75 });
	expect(c('github_writes_per_hour')).toMatchObject({ used: 45, limit: 400 });
	expect(c('github_writes_per_minute').refused).toBe(2);
	expect(c('neon_schedule_missed')).toMatchObject({ used: null });
	for (const x of m.ceilings) expect(x.source.length).toBeGreaterThan(0);
	expect(m.nearest).toBe('github_writes_per_minute');
	// The card names the nearest ceiling and its use.
	const lines = throughputLines(m);
	expect(lines.some((l) => /GitHub writes a minute/.test(l) && /75%/.test(l))).toBe(true);
});

test('verifier job time excludes skipped work and rejects partial, duplicate or untrusted timings', () => {
	const job = {
		id: 1,
		run_attempt: 1,
		created_at: iso(0),
		started_at: iso(H),
		completed_at: iso(2 * H),
		conclusion: 'success'
	};
	const other = { ...job, id: 2 };
	expect(jobTime([job, other], 2)).toBe(2 * H);
	expect(jobTime([job, { ...other, conclusion: 'skipped' }], 2)).toBe(H);
	expect(jobTime([job], 2)).toBeUndefined();
	expect(jobTime([job, job], 2)).toBeUndefined();
	for (const patch of [
		{ completed_at: null },
		{ started_at: iso(3 * H) },
		{ run_attempt: 2 },
		{ conclusion: null }
	])
		expect(jobTime([{ ...job, ...patch }], 1)).toBeUndefined();
});

test('one cumulative observation counts verified members and charges each verifier only once', async () => {
	const epoch = Date.parse('2025-03-01T00:00:00Z');
	const at = (hour: number) => iso(epoch + hour * H);
	const metrics = () => run('harness.metrics', { from: at(0), to: at(24) });
	const proof = '1'.repeat(64),
		key = '2'.repeat(64),
		runner = 'a'.repeat(40);
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [proof, key]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [
		runner,
		proof
	]);
	const admit = async (name: string, hour: number) => {
		const { id } = await run('intent.create', { title: name, state: 'working' });
		await sql('update intent set created_at=$2 where id=$1', [id, at(-1)]);
		const [{ revision }] = await sql('select delivery.admit($1,$2,$3) as revision', [
			id,
			name.repeat(40),
			proof
		]);
		await sql('update delivery.change set admitted_at=$2 where id=$1', [revision, at(hour)]);
		return revision;
	};
	const green = async (id: number, hour: number, bad: string[]) => {
		const [{ snapshot }] = await sql('select id as snapshot from delivery.take()');
		const tip = String(id).repeat(40);
		await sql("select delivery.compose($1,$2,$3,$4,'{}')", [snapshot, bad, tip, proof]);
		await sql('update delivery.snapshot set requested_at=now(),runner_sha=$2 where id=$1', [
			snapshot,
			runner
		]);
		await sql('select delivery.assign($1,$2)', [snapshot, String(id)]);
		await sql('select delivery.finish($1,$2,$3,$3,$3,$4,$5)', [
			snapshot,
			tip,
			proof,
			JSON.stringify({ [key]: true }),
			JSON.stringify([{ key, value: 1 }])
		]);
		await sql('update delivery.snapshot set finished_at=$2 where id=$1', [snapshot, at(hour)]);
		return snapshot;
	};
	await admit('b', 1);
	const conflict = await admit('c', 1);
	await green(1, 3, [conflict]);
	await admit('d', 4);
	const last = await green(2, 8, []);
	const [{ consent }] = await sql('select delivery.stage($1,$2,$2) as consent', [last, proof]);
	await sql(
		`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details,recorded_at)
 select id,candidate,manifest,artifact,policy,runner_sha,'3','1',proof,'{}',$2 from delivery.snapshot where id=$1`,
		[last, at(9)]
	);
	await sql('select delivery.authorize($1,$2,$3)', [last, consent, proof]);
	await sql('update delivery.release set signed_at=$1', [at(12)]);
	const pending = await metrics();
	expect(pending.idea_to_live.count).toBe(0);
	expect(pending.latency.observation.count).toBe(0);
	expect(pending.cost_per_verified.ci_minutes).toBeNull();
	expect(pending.ceilings.find((x: any) => x.name === 'actions_at_once').used).toBeNull();
	await sql('select delivery.observe($1,$2,$3,$3)', [last, '2'.repeat(40), proof]);
	await sql('update delivery.release set observed_at=$1', [at(17)]);
	const timed = (id: number, minutes: number): RunTime => ({
		id,
		started: epoch,
		ended: epoch + H,
		jobMs: minutes * 60000
	});
	const measure = (...runs: RunTime[]) => {
		provide('forge', recordingForge({ runTimes: async () => runs }).forge);
		return metrics();
	};
	const a = timed(1, 30),
		b = timed(2, 50),
		unrelated = timed(3, 80);
	const m = await measure(a, a, b, unrelated);
	expect(m.delivery).toMatchObject({
		admitted: 3,
		verified: 2,
		conflicts: 1,
		observed: 2,
		releases: 1
	});
	expect(m.latency).toEqual({
		verification: { count: 2, median_hours: 2, p80_hours: 4 },
		signing: { count: 1, median_hours: 3, p80_hours: 3 },
		observation: { count: 1, median_hours: 5, p80_hours: 5 }
	});
	expect(m.idea_to_live).toEqual({ count: 2, median_hours: 18, p80_hours: 18 });
	expect(m.cost_per_verified).toEqual({ ci_minutes: 40, checks: 1 });
	expect(m.ceilings.find((x: any) => x.name === 'actions_at_once').used).toBe(3);
	for (const sample of [
		[unrelated],
		[a, unrelated],
		[a, b, timed(1, 9)],
		[a, { ...b, ended: null }],
		[a, { ...b, jobMs: undefined }]
	])
		expect((await measure(...sample)).cost_per_verified.ci_minutes).toBeNull();
	provide(
		'forge',
		recordingForge({
			runTimes: async () => {
				throw Error('timing offline');
			}
		}).forge
	);
	const offline = await metrics();
	expect(offline.cost_per_verified).toEqual({ ci_minutes: null, checks: 1 });
	expect(offline.delivery.verified).toBe(2);
	provide('forge', null);
	await sql('update delivery.snapshot set readings=null where id=$1', [last]);
	expect((await metrics()).cost_per_verified.checks).toBeNull();
});
