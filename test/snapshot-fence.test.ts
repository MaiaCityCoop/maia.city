import { test, expect, afterEach } from 'bun:test';
import { useLocal } from './helpers/local';
import { recordingForge } from './helpers/fixtures';
import type { Write } from '../api/ops/forge-outbox';

const policy = '1'.repeat(64),
	sha = 'a'.repeat(40);
const opened: string[] = [];
let leased = false;
const forge = recordingForge({
	check: async () => {
		const [{ inflight }] = await sql(
			"select not_before>now() and sent_at is null as inflight from forge_outbox where kind='check'"
		);
		if (!inflight) throw Error('Missing send lease');
		await expect(activate()).rejects.toThrow('legacy effects pending');
		leased = true;
	},
	openPr: async ({ branch }) => {
		opened.push(branch);
		return 77;
	}
});
const { sql, ctx, run } = useLocal('delivery-fence', { forge: forge.forge });
const activate = () =>
	sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [sha, policy]);
const check: Write = {
	kind: 'check',
	check: { sha, name: 'maia judge', title: 'okay', summary: '', conclusion: 'success' }
};
afterEach(async () => {
	(await import('../api/cloud-worker')).setFire(null);
});

test('one authority excludes parked writes and in-flight leases, then blocks old actors and dispatches', async () => {
	const { send, drain } = await import('../api/ops/forge-outbox');
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql(`insert into forge_outbox(key,kind,adapter,body,not_before,parked_at)
values ('old','fire','claudeTasks','{"kind":"fire"}','infinity',now())`);
	await expect(activate()).rejects.toThrow('legacy effects pending');
	// Simulated operator reconciliation, including a delayed retry.
	await sql("update forge_outbox set parked_at=null where key='old'");
	await expect(activate()).rejects.toThrow('legacy effects pending');
	await sql("update forge_outbox set sent_at=now() where key='old'");
	expect(await send(ctx, check)).toBe('sent');
	expect(leased).toBe(true);
	await activate();
	const starts: string[] = [];
	(await import('../api/cloud-worker')).setFire(async (text) => {
		starts.push(text);
	});
	expect(await send(ctx, check)).toBe('none');
	expect(await send(ctx, { kind: 'fire', intent: 'watch', text: 'wake' })).toBe('none');
	const obsolete = [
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
	const { id: intent } = await run('intent.create', { title: 'Manual', state: 'working' });
	await run('intent.claim', { intent });
	await run('intent.update', { intent, branch: 'codex/manual' });
	const [{ seq }] = await sql('SELECT seq FROM intent WHERE id=$1', [intent]);
	expect((await run('intent.pr', { intent, title: 'Manual (I-' + seq + ')' })).sent).toBe('sent');
	expect(opened).toEqual(['codex/manual']);
	expect(starts).toEqual([]);
	expect(await sql('select key from forge_outbox where sent_at is null')).toEqual([]);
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
	expect(starts).toEqual([]);
	expect(
		await sql(`insert into forge_outbox(key,kind,adapter,body,not_before) values
('snapshot:7','dispatch','github','{"kind":"dispatch","snapshot":"7"}','infinity'),
('sample','mail','postmark','{"kind":"mail"}','infinity') returning key`)
	).toEqual([{ key: 'snapshot:7' }, { key: 'sample' }]);
});
