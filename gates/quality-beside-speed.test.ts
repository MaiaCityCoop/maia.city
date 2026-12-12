import { seedVerdict } from '../test/helpers/historical';
// G (I-302) Quality stands beside speed. Throughput is the measure, quality its constraint (I-273):
// harness.metrics always shows the revert rate, red mains, gate failures on main and expired claims
// beside merges per day, the same numbers for the window just before, and names each that rose, so
// a watcher (I-271) treats a rise like a ceiling. The Dashboard's Throughput card shows the quality
// line right under merges per day and names what rose.
import { beforeAll, expect, test } from 'bun:test';
import { throughputLines } from '../src/lib/throughput';
import { activeGate } from '../test/helpers/active-gate';
import { b64, claims, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const H = 3_600_000;
const { run, ctx, sql } = useLocal('gate-quality', { as: person as never });

beforeAll(async () => {
	(await import('../api/forge')).setForge(null);
});

async function note(intent: string, kind: string, title: string, at: number) {
	const id = crypto.randomUUID();
	await sql(`INSERT INTO trace (id, kind, title, actor, at) VALUES ($1, $2, $3, 'test', $4)`, [
		id,
		kind,
		title,
		new Date(at).toISOString()
	]);
	await sql(`INSERT INTO ref (from_id, rel, to_id) VALUES ($1, 'about', $2)`, [id, intent]);
}

test('quality numbers stand beside merges per day, against the window before, and a rise is named', async () => {
	const now = Date.now();
	const intent = (await run('intent.create', { title: 'Quality fixture' })).id as string;
	// The window before: two merges, nothing handed back. This window: two merges, one handed back.
	await note(intent, 'state', 'working -> merged', now - 30 * H);
	await note(intent, 'state', 'working -> merged', now - 29 * H);
	await note(intent, 'state', 'working -> merged', now - 3 * H);
	await note(intent, 'state', 'working -> merged', now - 2 * H);
	await note(intent, 'note', 'PR #9 cleared: back to a worker', now - H);
	// A gate fails on main in this window: one red main.
	const g = (await activeGate(
		person,
		gateDef('gates/quality-red.test.ts', {
			title: 'quality-red',
			scope: 'global',
			source: { base64: b64('// red') }
		})
	)) as { id: string; def_hash: string };
	const main = claims.main('c0'.padEnd(40, '1'), { runId: 'q1' });
	await seedVerdict(ctx, { gate_id: g.id, def_hash: g.def_hash, value: 0 }, main);

	const m = await run('harness.metrics', {
		from: new Date(now - 24 * H).toISOString(),
		to: new Date(now + H).toISOString()
	});
	const q = m.quality;
	expect(q.merged_per_day).toBe(m.flow.merged_per_day);
	expect(q.revert_rate).toBe(0.5);
	expect(q.red_mains).toBe(1);
	expect(q.main_gate_failures).toBe(1);
	expect(typeof q.expired_claims).toBe('number');
	expect(q.before).toMatchObject({ revert_rate: 0, red_mains: 0, main_gate_failures: 0 });
	expect(q.rising).toEqual(
		expect.arrayContaining(['revert_rate', 'red_mains', 'main_gate_failures'])
	);
	expect(q.source.length).toBeGreaterThan(0);

	// The card: the quality line right under merges per day, naming what rose.
	const lines = throughputLines(m);
	expect(lines[0]).toMatch(/merged .* a day/);
	expect(lines[1]).toMatch(/^Quality: 50% reverts, 1 red mains, 1 gate failures on main/);
	expect(lines[1]).toMatch(/rising: .*reverts/);
});
