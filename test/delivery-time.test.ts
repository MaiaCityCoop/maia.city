// I-457: from submitted to live in at most 180 s of machine time, the signature not counted. Live
// reads the time from its own records, so no change can report its own. A slow delivery stops the
// next signature until the delivery is faster; it never stops an installation.
import { beforeEach, expect, test } from 'bun:test';
import { liveRelease } from './helpers/live-release';

const paths = new Map<string, string[] | null>();
const live = liveRelease('delivery-time');
const { sql, ctx, provide, recorder, activate, start, signature, run } = live;
beforeEach(() =>
	provide('forge', {
		...recorder.forge,
		compare: async (_base: string, head: string) => {
			const touched = paths.get(head);
			if (touched === null) throw Error('GitHub unavailable');
			return (touched ?? ['src/lib/Thing.svelte']).map((path) => ({ path, status: 'modified' }));
		}
	})
);
type Job = Awaited<ReturnType<typeof start>>;

async function staged(seed: string, touched?: string[] | null) {
	const job = await start(seed);
	if (touched !== undefined) paths.set(job.candidate, touched);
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
const last = async () => (await import('../api/ops/delivery-time')).lastDelivery(ctx);

test('the signature costs nothing, every other second counts, and the next change is refused', async () => {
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
	expect(await run('release.pending')).toMatchObject({ snapshot: first.snapshot, limit_s: 180 });
	await ship(first);
	await timed(first, 100, 86_400, 80);
	expect(await last()).toEqual({ snapshot: first.snapshot, seconds: 180 });

	const second = await staged('d', null); // its paths cannot be read yet
	expect(await run('release.pending')).toMatchObject({ snapshot: second.snapshot });
	await timed(first, 101, 5, 80);
	await expect(run('release.pending')).rejects.toThrow('delivery_too_slow:181');

	// The person cannot sign around it either, not even with a challenge from before.
	await timed(first, 100, 5, 80);
	const { release, response } = await signature('time-before');
	await timed(first, 101, 5, 80);
	await expect(run('release.challenge', { release })).rejects.toThrow('delivery_too_slow');
	await expect(run('release.sign', { release, response })).rejects.toThrow('delivery_too_slow');

	// A change of the delivery itself is the way out. Unread paths were no proof of one.
	paths.set(second.candidate, ['delivery/runner.ts', 'src/lib/Thing.svelte']);
	expect(await run('release.pending')).toMatchObject({ snapshot: second.snapshot });
	await ship(second);
});

test('a missing time is not a pass, and a signed installation is never held up', async () => {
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
	expect(await last()).toEqual({ snapshot, seconds: null });
	await advance(ctx);
	const rows = await sql("select key from forge_outbox where key like 'live:'||$1||':%'", [
		third.snapshot
	]);
	expect(rows).toHaveLength(1);
	await third.observe();
	expect(await third.phase()).toBe('live');

	await sql('update delivery.change set admitted_at=null where head=$1', [third.candidate]);
	await staged('f');
	await expect(run('release.pending')).rejects.toThrow('delivery_too_slow:unknown');
	await timed(third, 700, 5, 40); // an ordinary change waits
	await expect(run('release.pending')).rejects.toThrow('delivery_too_slow:740');
	await timed(third, 100, 5, 40);
	expect(await run('release.pending')).toMatchObject({ name: expect.stringMatching(/^S-/) });
});

test('the board says why nothing can be signed', async () => {
	const { reviewFailure } = await import('../src/lib/release-card');
	expect(reviewFailure('delivery_too_slow:740')).toStartWith(
		'The last delivery took 12 min 20 s. The limit is 3 minutes'
	);
	expect(reviewFailure('delivery_too_slow:unknown')).toStartWith(
		'The last delivery has no measured time.'
	);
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
