// I-453: live starts every delivery step itself. Nothing is started twice, out of order or unsigned.
import { beforeEach, expect, test } from 'bun:test';
import type { DeliveryStep } from '../api/forge';
import { liveRelease } from './helpers/live-release';
const live = liveRelease('advance');
const { sql, ctx, provide, recorder, activate, start, signature, run } = live;

let started: DeliveryStep[] = [];
let answer: () => Promise<string> = async () => String(7000 + started.length);
let main = live.runner;
const forge = {
	...recorder.forge,
	history: async () => [main],
	start: async (step: DeliveryStep) => {
		started.push(step);
		return answer();
	}
};
const pass = async () => {
	const { advance } = await import('../api/ops/advance');
	const { drain } = await import('../api/ops/forge-outbox');
	const steps = await advance(ctx);
	await drain(ctx);
	return steps;
};
const liveStep = async (snapshot: string) => {
	const [{ receipt }] = await sql('select receipt from delivery.release where snapshot=$1', [
		snapshot
	]);
	return `live:${snapshot}:${receipt.slice(0, 12)}`;
};
const later = (minutes: number) =>
	sql(
		`update forge_outbox set sent_at=sent_at-make_interval(mins=>$1),
 parked_at=parked_at-make_interval(mins=>$1), not_before=now()-interval '1 second' where kind='advance'`,
		[minutes]
	);
beforeEach(() => {
	provide('forge', forge);
	started = [];
	main = live.runner;
	answer = async () => String(7000 + started.length);
});

/** The step names the last observed release, so its staging starts afresh after each one. */
const nextStep = (snapshot: string, n: number) =>
	expect.stringMatching(new RegExp(`^next:${snapshot}:\\d+#${n}$`));

test('a change drives itself to the signature, and from the signature to live', async () => {
	expect(await pass()).toEqual([]); // no stream yet: nothing may start
	await activate();
	expect(await pass()).toEqual([]);

	const { id } = await run('intent.create', { title: 'Waiting change', state: 'working' });
	await sql('select delivery.admit($1,$2,$3)', [id, 'd'.repeat(40), 'e'.repeat(64)]);
	expect(await pass()).toHaveLength(1);
	expect(started).toEqual([{ operation: 'publish', runner: live.runner }]);
	expect(await pass()).toEqual([]); // the same state asks once
	await sql("update delivery.change set state='superseded' where intent=$1", [id]);

	started = [];
	const job = await start('c');
	expect(await pass()).toEqual([]); // verification runs: nothing to do
	await job.finish();
	expect(await pass()).toEqual([nextStep(job.snapshot, 1)]);
	const [{ run_id: verifier }] = await sql('select run_id from delivery.snapshot where id=$1', [
		job.snapshot
	]);
	const target = {
		runner: live.runner,
		snapshot: job.snapshot,
		candidate: job.candidate,
		manifest: live.manifest,
		artifact: job.artifact,
		verifier
	};
	expect(started).toEqual([{ operation: 'next', ...target }]);

	// Proven on next, not signed: live waits for the person, however long.
	await job.attest();
	await later(600);
	expect(await pass()).toEqual([]);
	expect(started).toHaveLength(1);

	const { release, response } = await signature();
	await run('release.sign', { release, response });
	expect(await pass()).toEqual([`${await liveStep(job.snapshot)}#1`]);
	const [{ receipt }] = await sql('select receipt from delivery.release where snapshot=$1', [
		job.snapshot
	]);
	expect(started[1]).toEqual({ operation: 'live', ...target, signature: receipt });

	// An unanswered live deployment is never started again by itself.
	await later(60 * 24 * 3);
	const { drainJob } = await import('../api/ops/forge-outbox');
	await drainJob(ctx); // the daily cleanup keeps the record
	expect(await pass()).toEqual([]);
	expect(started).toHaveLength(2);
	await job.observe();
	expect(await pass()).toEqual([]);
});

test('waking Live starts the step itself, and a failure there is no failure of the caller', async () => {
	const { wake } = await import('../api/ops/advance');
	const job = await start('8');
	await job.finish();
	expect(await wake(ctx)).toEqual({ steps: 1, sent: 1 });
	expect(started.map((s) => s.operation)).toEqual(['next']);
	await job.attest();
	answer = async () => {
		throw Error('socket closed');
	};
	const { release, response } = await signature(`wake-${crypto.randomUUID()}`);
	await run('release.sign', { release, response });
	expect(await wake(ctx)).toEqual({ steps: 1, sent: 0 });
	await job.observe();
});

test('a red result, a lost answer and a refusal never start anything twice', async () => {
	const red = await start('d');
	await red.finish({ [live.key]: false });
	expect(await pass()).toEqual([]);

	// GitHub may have accepted it: the answer was lost. No resend until the wait is over.
	const job = await start('f');
	await job.finish();
	answer = async () => {
		throw Error('socket closed');
	};
	expect(await pass()).toEqual([nextStep(job.snapshot, 1)]);
	expect(await pass()).toEqual([]);
	await later(20);
	expect(await pass()).toEqual([]);
	expect(started).toHaveLength(1);
	answer = async () => '8001';
	await later(20);
	expect(await pass()).toEqual([nextStep(job.snapshot, 2)]);
	await later(600);
	expect(await pass()).toEqual([]); // two tries, then it waits for someone to look
	expect(started).toHaveLength(2);
	await job.attest();

	// A clear no from GitHub is asked again under the same number, after the backoff.
	const { release, response } = await signature(`advance-${crypto.randomUUID()}`);
	await run('release.sign', { release, response });
	answer = async () => {
		throw Error('github /repos/x/actions/workflows/delivery.yml/dispatches: 422 not yet');
	};
	expect(await pass()).toEqual([`${await liveStep(job.snapshot)}#1`]);
	answer = async () => '8002';
	await later(1);
	expect(await pass()).toEqual([]);
	expect(started.map((s) => s.operation)).toEqual(['next', 'next', 'live', 'live']);
	const rows = await sql(
		"select key,sent_at is not null as sent from forge_outbox where key like 'live:'||$1||':%'",
		[job.snapshot]
	);
	expect(rows).toEqual([{ key: `${await liveStep(job.snapshot)}#1`, sent: true }]);
	await job.observe();
});

test('a step that is no longer wanted when its turn comes is dropped, and two passes start one', async () => {
	const { advance } = await import('../api/ops/advance');
	const { drain } = await import('../api/ops/forge-outbox');
	const job = await start('9');
	await job.finish();
	const both = await Promise.all([advance(ctx), advance(ctx)]);
	expect(both.flat()).toEqual([nextStep(job.snapshot, 1)]);
	await job.attest(); // someone staged it meanwhile
	await drain(ctx);
	expect(started).toEqual([]);
});

test('a live deployment that already began is never started, even without its record', async () => {
	const job = await start('7');
	await job.finish();
	await job.attest();
	const { release, response } = await signature(`began-${crypto.randomUUID()}`);
	await run('release.sign', { release, response });
	const began = (effects: string) =>
		sql('update delivery.release set effects=$2 where snapshot=$1', [job.snapshot, effects]);
	await began('started');
	expect(await pass()).toEqual([]);
	await began('unused');
	expect(await pass()).toEqual([`${await liveStep(job.snapshot)}#1`]);
	await began('started');
	await job.observe();
	expect(started.map((s) => s.operation)).toEqual(['live']);
});

test('a verified change goes to next before the following one is verified', async () => {
	const job = await start('6');
	const { id } = await run('intent.create', { title: 'Arrives meanwhile', state: 'working' });
	await sql('select delivery.admit($1,$2,$3)', [id, '5'.repeat(40), 'e'.repeat(64)]);
	await job.finish();
	expect(await pass()).toEqual([nextStep(job.snapshot, 1)]);
	expect((await run('pipeline.steps')).map((s: { step: string }) => s.step)).toEqual([
		expect.stringMatching(new RegExp(`^next:${job.snapshot}:\\d+$`))
	]);
	// A step that used up its starts blocks nothing: the next result may take its place.
	await later(40);
	await pass();
	await later(40);
	expect((await pass()).map((s) => s.split(':')[0])).toEqual(['publish']);
	await sql("update delivery.change set state='superseded' where intent=$1", [id]);
	await job.attest();
});

test('a renewed consent is a new step, and a deployment nobody confirmed is shown, not repeated', async () => {
	const job = await start('4');
	await job.finish();
	await job.attest();
	const { release, response } = await signature(`renew-${crypto.randomUUID()}`);
	await run('release.sign', { release, response });
	const first = await liveStep(job.snapshot);
	expect(await pass()).toEqual([`${first}#1`]);
	await later(40);
	expect(await run('pipeline.steps')).toContainEqual(
		expect.objectContaining({ step: first, stuck: true })
	);
	await sql('update delivery.release set receipt=$2 where snapshot=$1', [
		job.snapshot,
		'f'.repeat(64)
	]);
	const renewed = await liveStep(job.snapshot);
	expect(await pass()).toEqual([`${renewed}#1`]);
	expect(started.map((s) => s.signature)).toEqual([expect.any(String), 'f'.repeat(64)]);
	await sql("update delivery.release set effects='started' where snapshot=$1", [job.snapshot]);
	expect(await run('pipeline.steps')).toEqual([
		expect.objectContaining({ step: renewed, stuck: false })
	]);
	await later(40);
	expect(await pass()).toEqual([]);
	expect(await run('pipeline.steps')).toEqual([
		expect.objectContaining({ step: renewed, stuck: true })
	]);
	await job.observe();
	expect(await run('pipeline.steps')).toEqual([]);
});

test('a moved main spends no start, and a refused start is not overtaken', async () => {
	const job = await start('3');
	await job.finish();
	main = '0'.repeat(40);
	expect(await pass()).toEqual([nextStep(job.snapshot, 1)]);
	expect(started).toEqual([]);
	main = live.runner;
	answer = async () => {
		throw Error('github /repos/x: 403 refused');
	};
	await later(1);
	expect(await pass()).toEqual([]);
	await sql("update forge_outbox set not_before=now()+interval '1 hour' where sent_at is null");
	await sql("update forge_outbox set parked_at=now()-interval '50 minutes' where sent_at is null");
	expect(await pass()).toEqual([]); // GitHub's refusal outlasts the step's wait
	answer = async () => '8003';
	await later(1);
	expect(await pass()).toEqual([]);
	expect(started).toHaveLength(2);
	await job.attest();
});

test('a delivery that cannot go on never holds back the other messages', async () => {
	const { run: pass } = await import('../api/ops/actors');
	const broken = {
		...ctx,
		db: {
			...ctx.db,
			transaction: async () => {
				throw Error('delivery is broken');
			}
		}
	};
	expect(await pass(broken as typeof ctx, { budgetMs: 1 })).toMatchObject({
		steps: [],
		outbox: { failed: 0 }
	});
});

test('pipeline.steps names a step that used up its starts', async () => {
	const job = await start('8');
	await job.finish();
	expect(await run('pipeline.steps')).toContainEqual(
		expect.objectContaining({
			step: expect.stringMatching(new RegExp(`^next:${job.snapshot}:\\d+$`)),
			started: 0,
			stuck: false
		})
	);
	await pass();
	await later(40);
	await pass();
	await later(40);
	expect(await run('pipeline.steps')).toContainEqual(
		expect.objectContaining({
			step: expect.stringMatching(new RegExp(`^next:${job.snapshot}:\\d+$`)),
			started: 2,
			of: 2,
			stuck: true
		})
	);
});
