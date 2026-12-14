// I-439: what happens when a release is bad or its installation dies half-way. Going back is a new
// release: no older one can be installed again, and nothing unsigned reaches live in between.
import { beforeEach, expect, test } from 'bun:test';
import type { DeliveryStep } from '../api/forge';
import { liveRelease } from './helpers/live-release';

const live = liveRelease('snapshot-rollback');
const { sql, ctx, provide, recorder, activate, start, signature, run } = live;
const started: DeliveryStep[] = [];
beforeEach(() => {
	provide('forge', {
		...recorder.forge,
		history: async () => [live.runner],
		start: async (step: DeliveryStep) => {
			started.push(step);
			return String(7000 + started.length);
		}
	});
});
/** Live paces what it asks of GitHub by the minute, so the minutes between two steps pass here. */
const later = (minutes: number) =>
	sql(
		`update forge_outbox set sent_at=sent_at-make_interval(mins=>$1),
 parked_at=parked_at-make_interval(mins=>$1)`,
		[minutes]
	);
const pass = async () => {
	await later(2);
	const { advance } = await import('../api/ops/advance');
	const { drain } = await import('../api/ops/forge-outbox');
	await advance(ctx);
	await drain(ctx);
};
const operations = () => started.splice(0).map((s) => s.operation);
const verified = async () => (await sql('select verified from delivery.stream'))[0].verified;
type Job = Awaited<ReturnType<typeof start>>;
async function sign(job: Job) {
	await job.finish();
	await pass();
	await job.attest();
	await pass();
	expect(started.filter((s) => s.operation === 'live' && s.snapshot === job.snapshot)).toEqual([]);
	const { release, response } = await signature(`rollback-${job.snapshot}`);
	await run('release.sign', { release, response });
}
async function ship(seed: string) {
	const job = await start(seed);
	await sign(job);
	await pass();
	await job.observe();
	expect(await job.phase()).toBe('live');
	expect(operations()).toEqual(['next', 'live']);
	return job;
}

test('a bad release is undone by a new signed one, through a red try and an outage', async () => {
	await activate();
	const good = await ship('c');
	const bad = await ship('d');

	// The good release of before is history: it can be neither staged nor installed again.
	await expect(good.stage()).rejects.toThrow('stale stage');
	await expect(good.observe()).rejects.toThrow('unexpected deployment');
	await pass();
	expect(operations()).toEqual([]);

	// A first try at undoing it is red: live and the base of the next work stay where they were.
	const red = await start('e');
	await red.finish({ [live.key]: false });
	await pass();
	expect(operations()).toEqual([]);
	expect(await verified()).toBe(bad.candidate);
	expect(await bad.phase()).toBe('live');

	// The undo passes and is signed. Its installation begins, and live goes silent.
	const undo = await start('f');
	await sign(undo);
	await pass();
	expect(operations()).toEqual(['next', 'live']);
	await sql("update delivery.release set effects='started' where snapshot=$1", [undo.snapshot]);
	await later(60 * 24);
	await pass();
	expect(operations()).toEqual([]); // half-installed: never started a second time by itself
	const [step] = await run('pipeline.steps');
	expect(step).toMatchObject({ stuck: true, started: 1, of: 1 });
	expect(step.step).toStartWith(`live:${undo.snapshot}:`);
	await expect(bad.observe()).rejects.toThrow('unexpected deployment');

	// Someone looked, live answers with the signed bytes, and the delivery goes on.
	await undo.observe();
	expect(await undo.phase()).toBe('live');
	expect(await run('pipeline.steps')).toEqual([]);
	expect(await verified()).toBe(undo.candidate);
	await ship('9');
});
