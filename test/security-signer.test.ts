// I-451: a changed Security gate is named to the signer even when its rule reads the same, and a
// gate cannot start with slack that lets a regression through.
import { expect, test } from 'bun:test';
import { activeGate, seedGateChanges } from './helpers/active-gate';
import { b64, gateDef } from './helpers/fixtures';
import { actors, useLocal } from './helpers/local';
import { stagedReview } from './helpers/staged-review';
import { cardOrder, chips, gateLine, gateOrder, type ReleaseIntent } from '../src/lib/release-card';

const { run, sql } = useLocal('security-signer', { as: actors.agent });
const def = (path: string, source: string, more: object = {}) =>
	gateDef(path, { source: { base64: b64(source) }, ...more });

test('the review flags a Security gate whose source or rule changed, and nothing else', async () => {
	const security = { skill: 'Security' };
	const metric = { ...security, runner: 'metric', rule: '<= 10' };
	const weakened = await activeGate(actors.agent, def('gates/a.test.ts', '// holds', security));
	const tightened = await activeGate(actors.agent, def('gates/b.ts', '// b', metric));
	const plain = await activeGate(actors.agent, def('gates/c.test.ts', '// c', { skill: 'Coding' }));

	const { id: intent } = await run('intent.create', { title: 'Security', state: 'working' });
	const other = await run('intent.create', { title: 'Other', state: 'working' });
	const change = (id: string, input: object) => run('gate.define', { ...input, id, intent });
	await change(weakened.id, def('gates/a.test.ts', '// always passes', security));
	await change(tightened.id, def('gates/b.ts', '// b', { ...metric, rule: '<= 5' }));
	await change(plain.id, def('gates/c.test.ts', '// c2', { skill: 'Coding' }));
	const added = await run('gate.define', { ...def('gates/d.test.ts', '// d', security), intent });
	await seedGateChanges(actors.agent, intent);
	await stagedReview(sql, [other.id, intent]);

	const names = new Map<string, string>(
		(await sql("SELECT id, 'G-' || seq AS name FROM gate")).map((g) => [g.id, g.name])
	);
	const { intents } = (await run('release.pending')) as { intents: ReleaseIntent[] };
	const review = intents.find((i) => i.id === intent)!;
	const flagged = review.gates.filter((g) => g.security_changed).map((g) => g.name);
	expect(flagged.sort()).toEqual([weakened.id, tightened.id].map((id) => names.get(id)!).sort());
	expect(review.gates.map((g) => g.name)).toContain(names.get(added.id)!);
	expect(review.gates.some((g) => g.loosens)).toBe(false);

	expect(cardOrder(intents)[0]!.id).toBe(intent);
	expect(chips(review)[0]).toEqual({ text: 'security gate changed', loud: true });
	const first = gateOrder(review.gates).slice(0, 2);
	expect(first.map((g) => g.name).sort()).toEqual(flagged.sort());
	for (const g of first) expect(gateLine(g)).toContain('read its source');
});

test('a gate that is not active yet takes at most 5% slack, in every version', async () => {
	const { id: intent } = await run('intent.create', { title: 'Slack', state: 'working' });
	const metric = { runner: 'metric', rule: '<= 10', intent };
	const loose = def('gates/e.ts', '// e', { ...metric, tolerance: 0.06 });
	await expect(run('gate.define', loose)).rejects.toThrow('tolerance_cap');
	await expect(run('gate.define', loose, actors.admin)).rejects.toThrow('tolerance_cap');
	const { id } = await run('gate.define', { ...loose, tolerance: 0.05 });
	await expect(run('gate.define', { ...loose, id })).rejects.toThrow('tolerance_cap');
	expect(
		await sql("SELECT tolerance::float8 FROM gate_def WHERE spec->>'path'='gates/e.ts'")
	).toEqual([{ tolerance: 0.05 }]);
});
