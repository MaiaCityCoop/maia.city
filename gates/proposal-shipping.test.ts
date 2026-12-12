// I-78: the stages after main are Merged, Proposal and Shipping, the same names everywhere.
// Samuel, 2026-12-07: Proposal is on next and waits for the one passkey signature; a card appears
// there only once next's checks passed (until then it stays in Merged, marked as being checked on
// next), so everything in Proposal can be signed. Shipping is signed: the release to live is
// running. Testing is gone, as a column and as a stored state.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { claims } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-ship', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { run, ci } = useLocal('ship', { as: admin });

const push = (branch: string, sha: string): CiClaims =>
	claims.main(sha, { branch: branch as 'main', runId: `r-${branch}-${sha.slice(0, 3)}` });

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

test('on next an intent stays merged, being checked; green moves it to proposal', async () => {
	const i = await run('intent.create', { title: 'Through next', state: 'working' });
	await run('intent.update', { intent: i.id, pr_number: 7801 });
	const merge = '7'.repeat(40);
	await ci('state.merged', { pr: 7801 }, push('main', merge));
	await ci('state.advance', { shas: [merge] }, push('next', '8'.repeat(40)));
	const onNext = (await run('intent.list')).find((x: { id: string }) => x.id === i.id);
	expect([onNext.state, Boolean(onNext.next_at)]).toEqual(['merged', true]);
	await ci('state.propose', { shas: [merge] }, push('next', '8'.repeat(40)));
	expect((await run('intent.get', { intent: i.id })).state).toBe('proposal');
	// Everything in Proposal is in the release waiting for the signature.
	const pending = await run('release.pending');
	expect(pending.intents.map((x: { id: string }) => x.id)).toContain(i.id);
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
	expect(readFileSync('api/ops/release.ts', 'utf8')).toMatch(/'proposal',\s*'shipping'/);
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
