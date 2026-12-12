import { seedVerdict } from '../test/helpers/historical';
import { beforeAll, expect, test } from 'bun:test';

import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, ctx } = useLocal('gate-main-all', { as: person });

beforeAll(async () => {
	const { setForge } = await import('../api/forge');
	setForge(null);
});

let n = 0;
const sha = () => `a11${(++n).toString(16)}`.padStart(40, '0');
async function gate(title: string, skill?: string) {
	return (await activeGate(
		person,
		gateDef(`gates/${title}.test.ts`, {
			title,
			scope: 'global',
			...(skill ? { skill } : {})
		})
	)) as { id: string; def_hash: string };
}
const planIds = async () => {
	const { plannedGates } = await import('../api/ops/gates');
	return new Set((await plannedGates(ctx, null)).map((g) => g.gate_id));
};
let b: { id: string; def_hash: string };
test('every active global and Security gate remains in the policy preview', async () => {
	const a = await gate('main-all-alpha', 'Security');
	b = await gate('main-all-beta', 'Coding');
	const ids = await planIds();
	expect(ids.has(a.id)).toBe(true);
	expect(ids.has(b.id)).toBe(true);
	for (const gate of await run('gate.list', { limit: 500 }))
		if (
			gate.state === 'active' &&
			gate.scope === 'global' &&
			['test', 'metric'].includes(gate.runner)
		)
			expect(ids.has(gate.id)).toBe(true);
});
const report = (sha: string, g: { id: string; def_hash: string }) =>
	seedVerdict(
		ctx,
		{ gate_id: g.id, def_hash: g.def_hash, value: 1 },
		{ sha, ref: 'refs/heads/main', runId: 'p' + sha, pr: null }
	);
const quality = async () => (await run('harness.metrics')).quality;

test('a gate active but unmeasured on main for more than one merge is named and rises', async () => {
	const all = [...(await planIds())];
	const others = ((await run('gate.list', { limit: 500 })) as any[]).filter(
		(g) => all.includes(g.id) && g.id !== b.id
	);
	// I-387: main's last two judged commits are ordered by verdict time, and PGlite's now() has
	// millisecond resolution. Merges come minutes apart; reported back to back here, two commits
	// could share a millisecond and tie, so the order of the last two was a coin toss. Each merge
	// starts on a later millisecond than the one before ended, as real merges do.
	const measure = async (s: string, skip: string[]) => {
		await Bun.sleep(2);
		for (const g of others) if (!skip.includes(g.id)) await report(s, g);
		if (!skip.includes(b.id)) await report(s, b);
	};
	await measure(sha(), []);
	// One merge without beta: still measured on one of main's last two commits.
	await measure(sha(), [b.id]);
	let q = await quality();
	expect(q.unmeasured_on_main).toEqual([]);
	// A second merge without it: an alarm.
	await measure(sha(), [b.id]);
	q = await quality();
	const name = ((await run('gate.list', { limit: 500 })) as any[]).find((g) => g.id === b.id).name;
	expect(q.unmeasured_on_main).toEqual([name]);
	expect(q.rising).toContain('unmeasured_on_main');
});
