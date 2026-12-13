import { inspect, requirePolicyWindow } from '../delivery/inspect';
import { test, expect } from 'bun:test';
import { useLocal } from './helpers/local';
import { recordingForge } from './helpers/fixtures';

const policy = '1'.repeat(64),
	sha = 'a'.repeat(40);
const opened: string[] = [];

const forge = recordingForge({
	openPr: async ({ branch }) => {
		opened.push(branch);
		return 77;
	}
});
const { sql, ctx, run } = useLocal('delivery-fence', { forge: forge.forge });
const activate = () =>
	sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [sha, policy]);
const check = {
	kind: 'check',
	check: {
		sha,
		name: 'maia judge',
		title: 'okay',
		summary: '',
		conclusion: 'success'
	}
};
test('one authority excludes parked writes and in-flight leases, then blocks old actors and dispatches', async () => {
	const { ROUTES } = await import('../api/outbox');
	expect(Object.hasOwn(ROUTES, 'check')).toBe(false);
	const { send, drain } = await import('../api/ops/forge-outbox');
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql(`insert into forge_outbox(key,kind,adapter,body,not_before,parked_at)
values ('old','fire','claudeTasks','{"kind":"fire"}','infinity',now())`);
	await expect(activate()).rejects.toThrow('legacy effects pending');
	// Simulated operator reconciliation, including a delayed retry.
	await sql("update forge_outbox set parked_at=null where key='old'");
	await expect(activate()).rejects.toThrow('legacy effects pending');
	await sql("update forge_outbox set sent_at=now() where key='old'");
	// A check issued by the previous runtime stays visible, even after its lease expires.
	await sql(
		"insert into forge_outbox(key,kind,adapter,body,not_before) values('old-check','check','github',$1,now()+interval '60 seconds')",
		[JSON.stringify(check)]
	);
	await expect(activate()).rejects.toThrow('legacy effects pending');
	await sql("update forge_outbox set not_before=now()-interval '1 minute' where key='old-check'");
	const oldCheck = () => sql("select * from forge_outbox where key='old-check'");
	const held = await oldCheck();
	expect(await drain(ctx)).toMatchObject({
		sent: 0,
		failed: 0,
		pending: 1,
		reconciliation: 1
	});
	expect(await oldCheck()).toEqual(held);
	expect((await inspect(ctx.db.pool)).blockers?.legacyEffects).toBe(1);
	expect((await run('actor.flows')).outbox).toMatchObject({
		waiting: 1,
		reconciliation: 1
	});
	await expect(activate()).rejects.toThrow('legacy effects pending');
	await sql("update forge_outbox set sent_at=now() where key='old-check'");
	// Unlike a fresh manual claim, a pre-cutover PR carries no lease provenance.
	// The old process might still be posting it when this process starts.
	await sql(`insert into forge_outbox(key,kind,adapter,body,not_before,error)
 select 'pr:old-'||n,'pr','github',jsonb_build_object('kind','pr','branch','old-'||n,
 'title','Old','body','private-body','draft',false) ||
 case when n=4 then jsonb_build_object('holder','abc','token',0,'intent',gen_random_uuid()) else '{}'::jsonb end,
 case when n=1 then now()+interval '60 seconds' else now()-interval '1 minute' end,
 case when n=2 then 'stale_before_send' when n=3 then 'unconfirmed' end
 from generate_series(1,4) n`);
	const pending = () => sql("select * from forge_outbox where key like 'pr:old-%' order by key");
	const before = await pending();
	expect(before).toHaveLength(4);
	const view = await inspect(ctx.db.pool);
	expect(view.blockers).toMatchObject({
		legacyEffects: 4,
		legacyPr: 4,
		stalePr: 0,
		uncertainPr: 0,
		pendingPr: 0
	});
	expect(JSON.stringify(view)).not.toContain('private-body');
	expect(() => requirePolicyWindow(view)).toThrow('Reconcile');
	await expect(activate()).rejects.toThrow('legacy effects pending');
	expect(await drain(ctx)).toMatchObject({
		sent: 0,
		failed: 0,
		reconciliation: 4
	});
	expect(await pending()).toEqual(before);
	expect(opened).toEqual([]);
	// Simulate reconciliation of every row except the request still in flight.
	await sql(
		"update forge_outbox set sent_at=now() where key in ('pr:old-2','pr:old-3','pr:old-4')"
	);
	await expect(activate()).rejects.toThrow('legacy effects pending');
	await sql("update forge_outbox set sent_at=now() where key='pr:old-1'");
	await activate();
	expect(
		await sql(`insert into forge_outbox(key,kind,adapter,body)
 select key,kind,adapter,body from forge_outbox where key='pr:old-1' returning id`)
	).toEqual([]);
	expect(
		await sql("update forge_outbox set sent_at=null where key='pr:old-1' returning id")
	).toEqual([]);

	const obsolete = [
		check,
		{ kind: 'survey' },
		{ kind: 'heal', action: { do: 'promote', to: 'live', sha } },
		{ kind: 'revert', sha, pr: 12, intent: null, gates: [] },
		{ kind: 'automerge', pr: { number: 12, head: sha, node: 'p' } }
	];
	expect(
		await sql(
			`INSERT INTO forge_outbox(key,kind,adapter,body)
 SELECT 'old:'||(body->>'kind'),body->>'kind','github',body
 FROM jsonb_array_elements($1::jsonb) AS w(body) RETURNING key`,
			[JSON.stringify(obsolete)]
		)
	).toEqual([]);
	const { id: intent } = await run('intent.create', {
		title: 'Manual',
		state: 'working'
	});
	await run('intent.claim', { intent });
	await run('intent.update', { intent, branch: 'codex/manual' });
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id=$1', [intent]);
	expect((await run('intent.pr', { intent, title: 'Manual (I-' + seq + ')' })).sent).toBe('sent');
	expect(opened).toEqual(['codex/manual']);
	expect(await sql("select key from forge_outbox where kind='fire' and sent_at is null")).toEqual(
		[]
	);
	expect(await sql('select key from forge_outbox where sent_at is null')).toEqual([]);
	// The unrelated rule-evals recorder alone may submit its one scores file.
	const scores = {
		kind: 'pr',
		branch: 'avenMAIA/rule-scores',
		title: 'Scores',
		draft: false,
		body: '',
		files: [{ path: 'test/evals/rule-scores.json', content: '{}' }]
	} as const;
	expect(await send(ctx, { ...scores, files: [{ path: 'other', content: '{}' }] })).toBe('none');
	expect(await send(ctx, { ...scores, files: [...scores.files] })).toBe('sent');
	expect(opened).toEqual(['codex/manual', scores.branch]);
	// Old webhook payloads, stale retries and forged kind labels cannot revive a write.
	expect(
		await sql(`insert into forge_outbox(key,kind,adapter,body) values
('legacy','dispatch','github','{"kind":"dispatch","workflow":"ci"}'),
('snapshot:3','dispatch','github','{"kind":"heal","snapshot":"3"}'),
('new','fire','claudeTasks','{"kind":"fire"}') returning key`)
	).toEqual([]);
	expect(await sql("update forge_outbox set sent_at=null where key='old' returning key")).toEqual(
		[]
	);
	await drain(ctx);
	expect(await sql("select key from forge_outbox where kind='fire' and sent_at is null")).toEqual(
		[]
	);
	expect(
		await sql(`insert into forge_outbox(key,kind,adapter,body,not_before) values
('snapshot:7','dispatch','github','{"kind":"dispatch","snapshot":"7"}','infinity'),
('sample','mail','postmark','{"kind":"mail"}','infinity') returning key`)
	).toEqual([{ key: 'snapshot:7' }, { key: 'sample' }]);
});
