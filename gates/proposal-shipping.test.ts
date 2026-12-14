import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { liveRelease } from '../test/helpers/live-release';
const { run, sql, start, activate, signature } = liveRelease('ship');
test('signed work moves on from Proposal to Shipping while Live confirms deployment', async () => {
	const { STATES, COLUMNS, COLUMN_LABEL, columnOf, activity, STATE_HINT } = await import(
		'../src/lib/stages'
	);
	expect([...STATES].slice(3)).toEqual(['merged', 'proposal', 'shipping', 'live']);
	expect(COLUMNS).not.toContain('testing');
	expect(COLUMN_LABEL.proposal).toBe('Proposal');
	expect(COLUMN_LABEL.shipping).toBe('Shipping');
	for (const state of ['merged', 'proposal', 'shipping'] as const) {
		expect(activity({ state }, false)).toBe('Needs reconciliation');
		expect(columnOf({ state, phase: 'ready to sign' }, false)).toBe('proposal');
		expect(columnOf({ state, phase: 'deploying' }, false)).toBe('shipping');
		expect(activity({ state, phase: 'deploying' }, false)).toBe('Signed · deploying');
	}
	expect(STATE_HINT.proposal).toMatch(/signature/i);
	expect(STATE_HINT.shipping).toMatch(/signed/i);
});

test('verified work awaits stage evidence and signed work awaits live observation', async () => {
	await activate();
	const j = await start('c');
	await j.finish();
	expect(await j.phase()).toBe('verifying');
	expect(await run('release.pending')).toBeNull();
	await j.attest();
	expect(await j.phase()).toBe('ready to sign');
	expect((await run('release.pending')).intents[0].id).toBe(j.id);
	await run('release.sign', await signature());
	expect(await run('release.pending')).toBeNull();
	expect(await j.phase()).toBe('deploying');
	const { BOARD_SQL } = await import('../api/ops/intents');
	const card = async () => (await sql(BOARD_SQL)).find((r) => r.id === j.id);
	const ask = () => run('intent.ask', { intent: j.id, question: 'Investigate the delay?' });
	const other = await run('intent.create', { title: 'Still waiting' });
	await run('intent.ask', { intent: other.id, question: 'Who reviews?' });
	await ask();
	expect((await card()).needs_decision).toBe('Investigate the delay?');
	await j.observe();
	expect(await j.phase()).toBe('live');
	await expect(ask()).rejects.toThrow('intent_completed');
	expect((await card()).needs_decision).toBeNull();
	expect((await run('decision.list')).intents.map((r: { id: string }) => r.id)).toEqual([other.id]);
	expect(
		(await run('intent.list')).find((r: { id: string }) => r.id === j.id).needs_decision
	).toBeNull();
	const detail = await run('intent.get', { intent: j.id });
	expect(detail.needs_decision).toBeNull();
	expect(detail.trace.filter((r: { kind: string }) => r.kind === 'blocked')).toHaveLength(1);
	expect(
		(await sql('SELECT needs_decision FROM intent WHERE id=$1', [j.id]))[0].needs_decision
	).toBe('Investigate the delay?');
});
test('only Live may assign shipping and the MCP rejects unknown states', async () => {
	const s = await run('intent.create', { title: 'Shipping by hand', state: 'working' });
	await expect(run('intent.move', { intent: s.id, state: 'shipping' })).rejects.toThrow(
		'delivery_state_owned'
	);
	expect((await run('intent.get', { intent: s.id })).state).toBe('working');
	await expect(run('intent.move', { intent: s.id, state: 'testing' })).rejects.toThrow();
	const { catalog } = (await import('../api/ops')) as unknown as {
		catalog: () => { name: string; description: string }[];
	};
	const move = catalog().find((o) => o.name === 'intent.move')!;
	expect(move.description).toMatch(/shipping/);
	expect(move.description).not.toMatch(/testing/);
});

test('signing moves the release to Shipping; the card shows Live verification', () => {
	expect(readFileSync('api/ops/snapshot-sign.ts', 'utf8')).toContain('delivery.authorize');
	const board = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
	expect(board).toContain('i.revision_state');
	expect(board).toContain('i.phase');
	expect(board).toMatch(/s === 'proposal'/);
	const migration = readdirSync('db/migrations/env').find((f) =>
		f.endsWith('_proposal_shipping.sql')
	);
	const sql = readFileSync(`db/migrations/env/${migration}`, 'utf8');
	expect(sql).toMatch(/SET state = 'merged' WHERE state = 'testing'/);
	expect(sql).toMatch(/SET state = 'shipping'/);
});

test('board and details distinguish held revisions from a new head awaiting review', async () => {
	const { activity } = await import('../src/lib/stages');
	const held = {
		state: 'working' as const,
		phase: 'building',
		revision_head: 'a'.repeat(40),
		revision_state: 'conflict'
	};
	expect(activity(held, false)).toBe('Last submission conflicted · PR head unavailable');
	expect(activity({ ...held, head_sha: held.revision_head }, false)).toBe('Merge conflict');
	expect(activity({ ...held, head_sha: 'b'.repeat(40) }, false)).toContain('Needs review');
	expect(activity({ ...held, phase: 'verifying', verified_snapshot: '7' }, false)).toContain(
		'Verified'
	);
	expect(activity({ ...held, phase: 'live' }, false)).toBe('Live');
});
