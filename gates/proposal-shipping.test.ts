import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { liveRelease } from '../test/helpers/live-release';
const { run, start, activate, signature } = liveRelease('ship');
test('signed work leaves Ready to sign while Live confirms deployment', async () => {
	const { STATES, COLUMNS, COLUMN_LABEL, columnOf, STATE_HINT } = await import('../src/lib/stages');
	expect([...STATES].slice(3)).toEqual(['merged', 'proposal', 'shipping', 'live']);
	expect(COLUMNS).not.toContain('testing');
	expect(COLUMN_LABEL.proposal).toBe('Ready to sign');
	expect(columnOf({ state: 'proposal' }, false)).toBe('proposal');
	expect(columnOf({ state: 'shipping' }, false)).toBe('merged');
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
	await j.observe();
	expect(await j.phase()).toBe('live');
});
test('the MCP speaks the same names: shipping is a state, testing is not', async () => {
	const s = await run('intent.create', { title: 'Shipping by hand', state: 'working' });
	await run('intent.move', { intent: s.id, state: 'shipping' });
	expect((await run('intent.get', { intent: s.id })).state).toBe('shipping');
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
