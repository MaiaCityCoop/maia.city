import { test, expect } from 'bun:test';
import { liveRelease } from './helpers/live-release';
import { throughputLines } from '../src/lib/throughput';

const { activate, start, run, sql, signature } = liveRelease('delivery-rates');
test('throughput counts green members and cumulative observations once by Live time', async () => {
	const end = Date.now() + 60000;
	const to = new Date(end).toISOString();
	const from = new Date(end - 3600000).toISOString();
	const stats = () => run('harness.metrics', { from, to });
	expect((await stats()).delivery).toBeNull();
	await activate();
	const a = await start('c');
	await a.finish();
	const b = await start('d');
	await b.finish();
	await b.attest();
	await run('release.sign', await signature());
	expect((await stats()).delivery).toMatchObject({
		admitted: 2,
		verified: 2,
		verified_per_hour: 2,
		observed: 0,
		releases: 0
	});
	await b.observe();
	const m = await stats();
	expect(m.delivery).toMatchObject({
		observed: 2,
		releases: 1,
		verified: 2,
		conflicts: 0,
		failed: 0,
		expired: 0
	});
	expect(throughputLines(m)[0]).toContain('2 verified per hour');
	const [{ at }] = await sql(
		'select observed_at::text as at from delivery.release where snapshot=$1',
		[b.snapshot]
	);
	const rates = (lo: string, hi: string) =>
		sql('select observed from delivery.rates($1,$2)', [lo, hi]);
	expect(await rates(from, at)).toEqual([{ observed: 0 }]);
	expect(await rates(at, to)).toEqual([{ observed: 2 }]);
});
