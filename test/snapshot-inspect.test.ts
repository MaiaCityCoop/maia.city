import { expect, test } from 'bun:test';
import { inspect, requirePolicyWindow } from '../delivery/inspect';
import { liveRelease } from './helpers/live-release';

const { ctx, sql, activate, start, run, signature } = liveRelease('inspect');
const status = () => inspect(ctx.db.pool);

test('incomplete installation or a disabled fence fails closed', async () => {
	expect(await status()).toMatchObject({
		installed: true,
		stream: null,
		policyReceipt: null,
		stageable: null,
		signed: null
	});
	for (const [breakIt, restore] of [
		[
			'alter table delivery.change rename column pr_chain to missing',
			'alter table delivery.change rename column missing to pr_chain'
		],
		[
			'alter table delivery.change alter column pr_chain drop not null',
			'alter table delivery.change alter column pr_chain set not null'
		],
		[
			"alter table delivery.change alter column pr_chain set default '{42}'",
			"alter table delivery.change alter column pr_chain set default '{}'"
		],
		[
			'alter table public.intent disable trigger reserve_pr_history',
			'alter table public.intent enable trigger reserve_pr_history'
		],
		[
			'alter index public.intent_pr_unique rename to missing',
			'alter index public.missing rename to intent_pr_unique'
		],
		[
			'alter function delivery.valid_pr(forge_outbox) rename to missing',
			'alter function delivery.missing(forge_outbox) rename to valid_pr'
		],
		[
			'alter table delivery.snapshot disable trigger stamp_finish',
			'alter table delivery.snapshot enable trigger stamp_finish'
		],
		[
			'alter function delivery.end_claims(jsonb) rename to missing_end_claims',
			'alter function delivery.missing_end_claims(jsonb) rename to end_claims'
		],
		[
			'alter table delivery.release disable trigger stamp_observation',
			'alter table delivery.release enable trigger stamp_observation'
		],
		[
			'alter table delivery.snapshot rename unavailable to missing',
			'alter table delivery.snapshot rename missing to unavailable'
		],
		[
			'alter table delivery.snapshot rename isolated to missing',
			'alter table delivery.snapshot rename missing to isolated'
		],
		[
			'alter function delivery.take(bigint,bigint) rename to missing',
			'alter function delivery.missing(bigint,bigint) rename to take'
		],
		[
			'alter table delivery.policy_request rename to missing',
			'alter table delivery.missing rename to policy_request'
		],
		[
			'create unique index old_pending on public.forge_outbox(key) where sent_at is null',
			'drop index public.old_pending'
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
				policyReceipt: null,
				stageable: null,
				signed: null,
				blockers: null
			});
		} finally {
			await sql(restore);
		}
	}
});

test('inspection rejects the old pending index and a stale exception covering legacy worker receipts', async () => {
	const {
		rows: [index]
	} = await ctx.db.pool.query<{ restore: string }>(
		"select pg_get_indexdef('public.forge_outbox_pending'::regclass) as restore"
	);
	for (const suffix of ['', " and (kind <> 'pr' or error is distinct from 'stale_before_send')"]) {
		await sql('drop index public.forge_outbox_pending');
		try {
			await sql(
				`create unique index forge_outbox_pending on public.forge_outbox(key) where sent_at is null${suffix}`
			);
			expect((await status()).installed).toBe(false);
		} finally {
			await sql('drop index if exists public.forge_outbox_pending');
			await sql(index.restore);
		}
		expect((await status()).installed).toBe(true);
	}
});

test('pending messages of retired actors remain visible without their contents', async () => {
	const key = 'legacy-inspection';
	await sql(
		`insert into actor_message(kind,key,type,payload) values('intent',$1,'wake','{"private":true}'),('post',$1,'test','{}')`,
		[key]
	);
	try {
		const view = await status();
		expect(view.blockers?.legacyMessages).toBe(1);
		expect(JSON.stringify(view)).not.toContain('private');
		await sql("update actor_message set handled_at=now() where key=$1 and kind='intent'", [key]);
		expect((await status()).blockers?.legacyMessages).toBe(0);
	} finally {
		await sql('delete from actor_message where key=$1', [key]);
	}
});

test('activation distinguishes retired work, held PRs and ordinary requests without revealing payloads', async () => {
	requirePolicyWindow(await status());
	try {
		await sql(`insert into forge_outbox(key,kind,adapter,body,task)
 select 'inspect:'||n,'fire','claudeTasks','{"kind":"fire","text":"sensitive-detail"}',case when n=2 then 'receipt' end
 from generate_series(1,2) n`);
		await sql(`insert into forge_outbox(key,kind,adapter,body,error)
 select 'pr:inspect-'||n,'pr','github',jsonb_build_object('kind','pr','branch','inspect-'||n,
 'intent',gen_random_uuid(),'token',1,'holder','fixture','title','test','body','','draft',false),
 case when n=3 then 'stale_before_send' when n=4 then 'unconfirmed: PR #42' end
 from generate_series(3,5) n`);
		const view = await status();
		expect(view.blockers).toMatchObject({
			legacyEffects: 2,
			legacyPr: 0,
			workerRequests: 1,
			workerReceipts: 1,
			stalePr: 1,
			uncertainPr: 1,
			pendingPr: 1
		});
		expect(JSON.stringify(view)).not.toContain('sensitive-detail');
		expect(() => requirePolicyWindow(view)).toThrow('Reconcile');
		await sql("update forge_outbox set sent_at=now() where key like 'inspect:%'");
		requirePolicyWindow(await status());
	} finally {
		await sql("delete from forge_outbox where key like 'inspect:%' or key like 'pr:inspect-%'");
	}
});

test('leased and parked check runs block activation until reconciled without exposing payloads', async () => {
	try {
		await sql(`insert into forge_outbox(key,kind,adapter,body,not_before,parked_at)
 select 'inspect-check:'||n,'check','github','{"kind":"check","summary":"private-result"}',
 now()+interval '1 minute',case when n=2 then now() end from generate_series(1,2) n`);
		const held = await status();
		expect(held.blockers).toMatchObject({ legacyChecks: 2, legacyEffects: 2 });
		expect(JSON.stringify(held)).not.toContain('private-result');
		expect(() => requirePolicyWindow(held)).toThrow('Reconcile');
		await sql("update forge_outbox set sent_at=now() where key like 'inspect-check:%'");
		const cleared = await status();
		expect(cleared.blockers).toMatchObject({ legacyChecks: 0, legacyEffects: 0 });
		requirePolicyWindow(cleared);
	} finally {
		await sql("delete from forge_outbox where key like 'inspect-check:%'");
	}
});

test('only the latest unambiguous receipt matching the stream is public', async () => {
	await activate();
	const receipt = 'a'.repeat(64);
	const seed = async (hash: string, seconds: number) =>
		(
			await sql(
				`insert into delivery.policy_request
 (intent,base,runner,policy,changes,signed_by,assertion,receipt,signed_at)
 select gen_random_uuid(),verified,runner,policy,'[]','private-owner','{"private":true}',$1,
 timestamptz '2026-01-01 00:00:00+00' + $2 * interval '1 second' from delivery.stream returning id`,
				[hash, seconds]
			)
		)[0].id;
	try {
		expect((await status()).policyReceipt).toBeNull();
		const request = await seed(receipt, 0);
		await sql('update delivery.stream set verified=$1', ['d'.repeat(40)]);
		const view = await status();
		expect(view.policyReceipt).toEqual({
			request,
			base: 'a'.repeat(40),
			signedAt: expect.any(String),
			receipt
		});
		expect(Date.parse(view.policyReceipt!.signedAt)).toBe(Date.UTC(2026, 0, 1));
		expect(JSON.stringify(view)).not.toContain('private');
		const latest = await seed('b'.repeat(64), 1);
		await sql('update delivery.policy_request set runner=$2 where id=$1', [latest, 'c'.repeat(40)]);
		expect((await status()).policyReceipt).toBeNull();
		await sql(
			'update delivery.policy_request set runner=(select runner from delivery.stream), cancelled_at=now() where id=$1',
			[latest]
		);
		expect((await status()).policyReceipt).toBeNull();
		await sql('update delivery.policy_request set cancelled_at=null where id=$1', [latest]);
		await seed('c'.repeat(64), 1);
		expect((await status()).policyReceipt).toBeNull();
	} finally {
		await sql("delete from delivery.policy_request where signed_by='private-owner'");
		await sql('delete from delivery.stream');
		await sql('delete from delivery.policy where digest=$1', ['1'.repeat(64)]);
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
