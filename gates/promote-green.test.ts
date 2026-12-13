import { expectOnlyVerifiers } from '../test/helpers/forge-effects';
import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run, signature, sql, recorder, manifest } = liveRelease('recover-signed');
test('a lost deploy acknowledgment leaves one durable request and never promotes twice', async () => {
	await activate();
	const j = await start('c');
	await j.finish();
	await j.attest();
	const requests = () =>
		sql(
			'select snapshot::text,receipt from delivery.release where receipt is not null and observed is null'
		);
	expect(await requests()).toEqual([]);
	const auth = await signature();
	const { receipt } = await run('release.sign', auth);
	const expected = [{ snapshot: j.snapshot, receipt }];
	expect(await requests()).toEqual(expected);
	await expect(j.observe('f'.repeat(40))).rejects.toThrow();
	await expect(run('release.sign', auth)).rejects.toThrow();
	expect(await requests()).toEqual(expected);
	expect(recorder.dispatched).toHaveLength(1);
	await j.observe();
	expect(await requests()).toEqual([]);
	await expect(j.observe()).rejects.toThrow('unexpected deployment');
	await expectOnlyVerifiers(sql, recorder, {
		snapshot: j.snapshot,
		candidate: j.candidate,
		manifest
	});
});
