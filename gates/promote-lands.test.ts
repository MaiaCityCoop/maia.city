import { expectOnlyVerifiers } from '../test/helpers/forge-effects';
import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run, sql, signature, recorder, manifest } = liveRelease('atomic-sign');
test('the signed artifact is the durable deployment request and signing failures roll back every effect', async () => {
	await activate();
	const j = await start('c');
	await j.finish();
	await j.attest();
	await expect(j.observe()).rejects.toThrow('unexpected deployment');
	const auth = await signature();
	await sql(
		`create function reject_receipt() returns trigger language plpgsql as $$begin raise exception 'receipt unavailable'; end $$`
	);
	await sql(
		'create trigger rejected before update of receipt on delivery.release for each row execute function reject_receipt()'
	);
	await expect(run('release.sign', auth)).rejects.toThrow('receipt unavailable');
	expect(await sql('select counter from passkey')).toEqual([{ counter: 0 }]);
	expect(await sql('select signed_at,assertion,receipt from delivery.release')).toEqual([
		{ signed_at: null, assertion: null, receipt: null }
	]);
	expect(await j.phase()).toBe('ready to sign');
	await sql('drop trigger rejected on delivery.release');
	const signed = await run('release.sign', auth);
	expect(signed.receipt).toMatch(/^[a-f0-9]{64}$/);
	expect(await j.phase()).toBe('deploying');
	expect(await sql('select counter from passkey')).toEqual([{ counter: 1 }]);
	expect(await sql("select kind from forge_outbox where kind<>'dispatch'")).toEqual([]);
	await expectOnlyVerifiers(sql, recorder, {
		snapshot: j.snapshot,
		candidate: j.candidate,
		manifest
	});
	await j.observe();
	expect(await j.phase()).toBe('live');
});
