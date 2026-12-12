import { expect, test } from 'bun:test';
import { inspect } from '../delivery/inspect';
import { liveRelease } from './helpers/live-release';

const { ctx, sql, activate, start, run, signature } = liveRelease('inspect');
const status = () => inspect(ctx.db.pool);

test('incomplete installation or a disabled fence fails closed', async () => {
	expect(await status()).toMatchObject({
		installed: true,
		stream: null,
		stageable: null,
		signed: null
	});
	for (const [breakIt, restore] of [
		[
			'alter table delivery.policy_request rename to missing',
			'alter table delivery.missing rename to policy_request'
		],
		[
			'alter table public.forge_outbox disable trigger fence_delivery',
			'alter table public.forge_outbox enable trigger fence_delivery'
		],
		[
			'alter table delivery.stream disable trigger activate_delivery',
			'alter table delivery.stream enable trigger activate_delivery'
		]
	]) {
		await sql(breakIt);
		try {
			expect(await status()).toEqual({
				installed: false,
				stream: null,
				stageable: null,
				signed: null,
				blockers: null
			});
		} finally {
			await sql(restore);
		}
	}
});

test('inspection exposes current dispatch pins only, withholding signatures and superseded releases', async () => {
	await activate();
	const a = await start('c');
	expect(await status()).toMatchObject({
		blockers: { active: a.snapshot, queued: 1 },
		stageable: null
	});
	await a.finish();
	expect((await status()).stageable?.snapshot).toBe(a.snapshot);
	const b = await start('d');
	await b.finish();
	const pins = {
		snapshot: b.snapshot,
		candidate: b.candidate,
		manifest: '3'.repeat(64),
		artifact: b.artifact,
		verifier: '2'
	};
	expect(await status()).toMatchObject({
		installed: true,
		stream: { verified: b.candidate },
		blockers: { unobserved: 2 },
		stageable: pins,
		signed: null
	});
	await b.attest();
	expect((await status()).stageable).toBeNull();
	const { receipt } = await run('release.sign', await signature());
	const signed = await status();
	expect(signed.signed).toEqual(pins);
	expect(JSON.stringify(signed)).not.toContain(receipt);
	await b.observe();
	expect(await status()).toMatchObject({
		blockers: { unobserved: 0 },
		stageable: null,
		signed: null
	});
});
