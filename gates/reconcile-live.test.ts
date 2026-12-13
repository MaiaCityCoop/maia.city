import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { recordingForge } from '../test/helpers/fixtures';
const { forge, dispatched } = recordingForge();
const { ctx, sql } = useLocal('snapshot-dispatch', { forge });

test('Live dispatches only a fully composed immutable lease once and rejects incomplete or duplicate reports', async () => {
	const { dispatchSnapshot } = await import('../api/ops/snapshot');
	const { drain } = await import('../api/ops/forge-outbox');
	const base = '1'.repeat(40),
		policy = '2'.repeat(64),
		candidate = '3'.repeat(40),
		manifest = '4'.repeat(64),
		extra = '5'.repeat(64);
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [base, policy]);
	await sql('select delivery.admit($1,$2,$3)', [crypto.randomUUID(), '6'.repeat(40), policy]);
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	const dispatch = () => dispatchSnapshot(ctx.db.pool, snapshot, forge.dispatch!);
	expect(await dispatch()).toBe(false);
	await sql("select delivery.compose($1,'{}',$2,$3,array[$4::delivery.digest])", [
		snapshot,
		candidate,
		manifest,
		extra
	]);
	await expect(
		sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, '7'.repeat(40), manifest])
	).rejects.toThrow();
	expect(await sql("select body from forge_outbox where adapter='github'")).toEqual([
		{ body: { kind: 'dispatch', snapshot } }
	]);
	await drain(ctx);
	await drain(ctx);
	expect(await dispatch()).toBe(false);
	expect(dispatched).toEqual([{ snapshot, candidate, manifest }]);
	await expect(sql("select delivery.assign($1,'999')", [snapshot])).rejects.toThrow(
		'invalid assignment'
	);
	const finish = (tip: string, m: string, values: Record<string, boolean>) =>
		sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
			snapshot,
			tip,
			m,
			'8'.repeat(64),
			'9'.repeat(64),
			JSON.stringify(values),
			JSON.stringify(Object.keys(values).map((key) => ({ key, value: 1 })))
		]);
	const pass = { [policy]: true, [extra]: true };
	await expect(finish(candidate, manifest, { [policy]: true })).rejects.toThrow(
		'incomplete or unexpected verdicts'
	);
	await expect(finish(candidate, manifest, { ...pass, ['b'.repeat(64)]: true })).rejects.toThrow(
		'incomplete or unexpected verdicts'
	);
	await expect(finish(base, manifest, pass)).rejects.toThrow();
	await expect(finish(candidate, extra, pass)).rejects.toThrow();
	expect(await sql('select verified from delivery.stream')).toEqual([{ verified: base }]);
	await finish(candidate, manifest, pass);
	await expect(finish(candidate, manifest, pass)).rejects.toThrow();
	expect(await sql('select verified,active from delivery.stream')).toEqual([
		{ verified: candidate, active: null }
	]);
	expect(await sql('select state from delivery.change')).toEqual([{ state: 'verified' }]);
});
