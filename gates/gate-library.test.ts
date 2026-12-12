import { verifyGate } from '../test/helpers/verified-gate';
import { gateDef, b64 } from '../test/helpers/fixtures';
import { historicalMain, seedVerdict } from '../test/helpers/historical';
// G-8 (I-17) The gate library for the viewer: every gate with its latest verdict and usage.
// v2 (I-73): fixture gates become active through a merged intent (test/helpers/active-gate.ts).
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { activeGate } from '../test/helpers/active-gate';

let runOp: (name: string, input: unknown, user: any) => Promise<any>;
const { ctx, sql } = useLocal('gate-lib');
const admin = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const traveler = { id: 'u-t', name: 'Tom', role: 'traveler', liveRole: 'traveler', agent: false };

beforeAll(async () => {
	({ runOp } = await import('../api/ops'));
});

const define = (title: string, scope: string) =>
	activeGate(
		admin,
		gateDef(`gates/${title}.test.ts`, {
			title,
			scope,
			source: { base64: b64(title) }
		})
	);

test('gate.library lists every gate, global first, with its latest verdict and usage', async () => {
	const g = await define('global-one', 'global');
	const r = await define('referenced-one', 'referenced');
	const intent = await runOp('intent.create', { title: 'Uses it' }, admin);
	await runOp('intent.require', { intent: intent.id, gate: r.id }, admin);
	const sha = 'c'.repeat(40);
	await seedVerdict(
		ctx,
		{ gate_id: g.id, def_hash: g.def_hash, value: 1 },
		historicalMain(sha, '1')
	);

	const lib = await runOp('gate.library', {}, admin);
	expect(lib[0]).toMatchObject({
		name: expect.stringMatching(/^G-\d+$/),
		scope: 'global',
		state: 'active'
	});
	const gl = lib.find((x: { id: string }) => x.id === g.id);
	expect(gl.latest).toBeNull();
	const history = await runOp('gate.get', { id: g.id }, admin);
	expect(history.verdicts[0]).toMatchObject({ pass: true, value: 1, commit_sha: sha });
	const { candidate, snapshot } = await verifyGate(sql, intent.id, g);
	const verified = (await runOp('gate.library', {}, admin)).find(
		(x: { id: string }) => x.id === g.id
	);
	expect(verified.latest).toMatchObject({ pass: true, value: 1, commit_sha: candidate, snapshot });
	const rl = lib.find((x: { id: string }) => x.id === r.id);
	// Required by 'Uses it' and by the intent that proposed it.
	expect([rl.latest, rl.required_by]).toEqual([null, 2]);
	for (const k of ['title', 'runner', 'rule', 'strength', 'baseline', 'def_hash'])
		expect(gl).toHaveProperty(k);
});

test('only admins read the library', async () => {
	await expect(runOp('gate.library', {}, traveler)).rejects.toThrow('forbidden');
});
