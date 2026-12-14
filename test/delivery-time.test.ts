// I-457: from submitted to live within the hard limit of machine time, the signature not counted. Live
// reads the time from its own records, so no change can report its own. A slow delivery is said on
// the card where the next release is signed; it stops neither a signature nor an installation.
import { expect, test } from 'bun:test';
import { DELIVERY_LIMIT_S } from '../api/ops/delivery-time';
import { liveRelease } from './helpers/live-release';

const live = liveRelease('delivery-time');
const { sql, ctx, activate, start, signature, run } = live;
type Job = Awaited<ReturnType<typeof start>>;

async function staged(seed: string) {
	const job = await start(seed);
	await job.finish();
	await job.attest();
	return job;
}
/** Sets what Live recorded: seconds to next, seconds of the person, seconds to live. */
const timed = (job: Job, next: number | null, person: number, after: number) =>
	sql(
		`with r as (update delivery.release set signed_at=now()-make_interval(secs=>$4),observed_at=now()
 where snapshot=$1 returning signed_at),
 e as (update delivery.stage_evidence set recorded_at=(select signed_at from r)-make_interval(secs=>$3)
 where snapshot=$1 returning recorded_at)
 update delivery.change set admitted_at=(select recorded_at from e)-make_interval(secs=>$2) where head=$5`,
		[job.snapshot, next, person, after, job.candidate]
	);
async function ship(job: Job) {
	const { release, response } = await signature('time-' + job.snapshot);
	await run('release.sign', { release, response });
	await job.observe();
}
const LIMIT = DELIVERY_LIMIT_S;
const last = async () => (await import('../api/ops/delivery-time')).lastDelivery(ctx);

test('the signature costs nothing, every other second counts, and a slow delivery is said but stops nothing', async () => {
	await activate();
	expect(await last()).toBeNull(); // nothing was delivered yet: nothing to hold against it

	// The round that brings the limit was signed on the Live before it. However long it took, the
	// next ordinary change can be signed; that one is the first held to the limit.
	const bringing = await staged('b');
	await ship(bringing);
	await sql(
		"update delivery.release set signed_payload=signed_payload-'limit_s' where snapshot=$1",
		[bringing.snapshot]
	);
	await timed(bringing, 600, 5, 170);
	expect(await last()).toBeNull();
	const first = await staged('c');
	expect(await run('release.pending')).toMatchObject({ snapshot: first.snapshot, limit_s: LIMIT });
	await ship(first);
	await timed(first, LIMIT - 80, 86_400, 80);
	expect(await last()).toEqual({ snapshot: first.snapshot, seconds: LIMIT, limit: LIMIT });

	const second = await staged('d');
	expect(await run('release.pending')).toMatchObject({ snapshot: second.snapshot, slow: null });
	await timed(first, LIMIT - 79, 5, 80);
	expect(await run('release.pending')).toMatchObject({
		snapshot: second.snapshot,
		slow: { snapshot: first.snapshot, seconds: LIMIT + 1, limit: LIMIT }
	});
	// Ordinary changes are signed all the same, both in one release, and go live.
	const rider = await staged('1');
	await ship(rider);
	for (const job of [second, rider]) expect(await job.phase()).toBe('live');

	// The slowest change counts, each until it was first proven on next.
	const evidence = (job: Job, ago: number) =>
		sql(
			'update delivery.stage_evidence set recorded_at=now()-make_interval(secs=>$2) where snapshot=$1',
			[job.snapshot, ago]
		);
	const admitted = (job: Job, ago: number) =>
		sql('update delivery.change set admitted_at=now()-make_interval(secs=>$2) where head=$1', [
			job.candidate,
			ago
		]);
	await timed(rider, 20, 5, 30);
	await evidence(second, 1000);
	await admitted(second, 1070);
	expect(await last()).toMatchObject({ seconds: 100 });

	// Each release is held to the limit its owner signed, not to a later one.
	await sql(
		`update delivery.release set signed_payload=signed_payload||'{"limit_s":60}' where snapshot=$1`,
		[rider.snapshot]
	);
	await staged('3');
	expect((await run('release.pending')).slow).toMatchObject({ seconds: 100, limit: 60 });
	await sql(
		`update delivery.release set signed_payload=signed_payload||jsonb_build_object('limit_s',$2::int) where snapshot=$1`,
		[rider.snapshot, LIMIT]
	);
	expect(await run('release.pending')).toMatchObject({ slow: null });
});

test('a missing time is said too, and a signed installation is never held up', async () => {
	const { advance } = await import('../api/ops/advance');
	const [{ snapshot }] = await sql(
		'select max(snapshot)::text as snapshot from delivery.release where observed is not null'
	);
	const third = await staged('e');
	await sql('update delivery.release set observed_at=now() where snapshot=$1', [snapshot]);
	const { release, response } = await signature('time-third');
	await run('release.sign', { release, response });
	// The delivery before turns out unknown while this one installs: it goes on to the end.
	await sql('update delivery.release set observed_at=null where snapshot=$1', [snapshot]);
	expect(await last()).toEqual({ snapshot, seconds: null, limit: LIMIT });
	await advance(ctx);
	const rows = await sql("select key from forge_outbox where key like 'live:'||$1||':%'", [
		third.snapshot
	]);
	expect(rows).toHaveLength(1);
	await third.observe();
	expect(await third.phase()).toBe('live');

	await sql('update delivery.change set admitted_at=null where head=$1', [third.candidate]);
	await staged('f');
	expect((await run('release.pending')).slow).toMatchObject({ seconds: null });
	await timed(third, 700, 5, 40);
	expect((await run('release.pending')).slow).toMatchObject({ seconds: 740 });
	await timed(third, 100, 5, 40);
	expect((await run('release.pending')).slow).toBeNull();
});

test('the limit is at most 9 minutes: Samuel raised it from 7 until the front door is live (I-461)', () => {
	expect(LIMIT).toBeLessThanOrEqual(540);
});

test('the card says in red how slow the last delivery was', async () => {
	const { slowLine } = await import('../src/lib/release-card');
	expect(slowLine({ seconds: 740, limit: 480 })).toBe(
		'The last delivery took 12 min 20 s. The limit is 8 min 0 s without your signature.'
	);
	expect(slowLine({ seconds: null, limit: 180 })).toStartWith(
		'The last delivery has no measured time. The limit is 3 min 0 s'
	);
	const card = await Bun.file('src/lib/SignRelease.svelte').text();
	expect(card).toContain('<p class="text-caption loud">{slowLine(release.slow)}</p>');
});

test('a finished job may ask for the next step at once, anyone may, and it decides nothing', async () => {
	const { app } = await import('../api/index');
	const ask = () =>
		(app as { request: (p: string, i: RequestInit) => Promise<Response> }).request(
			'/jobs/advance',
			{
				method: 'POST'
			}
		);
	const answer = await ask();
	expect(answer.status).toBe(200);
	expect(await answer.json()).toEqual({ steps: expect.any(Number), sent: expect.any(Number) });
	expect((await ask()).status).toBe(429); // no oftener than every five seconds
	const { JOBS } = await import('../api/jobs');
	expect(JOBS['/jobs/advance']).toEqual({ op: 'job.advance', minInterval: 5 }); // no second clock
});
