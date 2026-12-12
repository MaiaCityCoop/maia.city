// I-272: signing reviews intents, not diffs. The release waiting in Proposal shows, per intent,
// the goal's First principles, its gate changes with their rules (a loosening flagged), the risky
// areas its snapshot touches, whether the
// change is quiet (tests and gates only), and its numbers: fix rounds, reverts, idea to proposal.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { stagedReview } from '../test/helpers/staged-review';
import { b64, claims, gateDef, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-review', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const changes = new Map<string, string[]>();
const { run, ci, sql } = useLocal('review', {
	as: admin,
	forge: recordingForge({
		compare: async (_base, head) =>
			(changes.get(head) ?? []).map((path) => ({ path, status: 'modified' }))
	}).forge
});

const main = (sha: string): CiClaims => claims.main(sha, { runId: `r-${sha.slice(0, 4)}` });

const def = (source: string, more: object = {}) =>
	gateDef(`gates/review-${source.length}.ts`, {
		title: 'Holds',
		runner: 'metric',
		rule: '<= 10',
		scope: 'global',
		source: { base64: b64(source) },
		...more
	});

const PRINCIPLES = 'Cuts the old path. Unifies the rule in one place.';

async function member(title: string, pr: number, paths?: string[]) {
	const i = await run('intent.create', { title, state: 'working' });
	const goal = `## Goal\n\nDo it.\n\n## First principles\n\n${PRINCIPLES}\n\n## Touches\n\n- x`;
	await run('intent.update', { intent: i.id, goal, pr_number: pr });
	if (paths) changes.set(String(pr - 9100).padStart(40, '0'), paths);
	return i;
}

test('the Proposal shows each intent principles, gate changes with rules, risk areas and numbers', async () => {
	const { activeGate } = await import('../test/helpers/active-gate');
	const kept = await activeGate(admin, def('// kept v1'));
	const dropped = await activeGate(admin, def('// dropped v1 .'));

	const sha = 'c'.repeat(40);
	const risky = await member('Risky change', 9101, [
		'api/access/capabilities.json',
		'db/migrations/env/20990101000000_x.sql',
		'.github/workflows/deploy.yml',
		'api/billing/polar.ts',
		'mods/maia/hooks.ts',
		'src/lib/Thing.svelte'
	]);
	await run('gate.define', def('// kept v2', { id: kept.id, intent: risky.id, rule: '<= 5' }));
	await run('gate.define', def('// brand new gate', { intent: risky.id, rule: '== 1' }));
	await run('gate.retire', { id: dropped.id, intent: risky.id });
	await run('trace.append', { intent: risky.id, kind: 'note', title: 'Fix round 1: lint' });
	await run('trace.append', { intent: risky.id, kind: 'note', title: 'Fix round 2: types' });
	await run('trace.append', {
		intent: risky.id,
		kind: 'note',
		title: 'Reverted on main: back to a worker'
	});
	await ci('gate.apply', { pr: 9101 }, main(sha));

	const quiet = await member('Only tests', 9102, ['gates/some.test.ts', 'test/helpers/x.ts']);
	const unknown = await member('No paths reported', 9103);
	await stagedReview(sql, [risky.id, quiet.id, unknown.id]);
	const pending = await run('release.pending');
	const by = (id: string) => pending.intents.find((x: { id: string }) => x.id === id);

	const r = by(risky.id);
	expect(r.principles).toBe(PRINCIPLES);
	const gates = Object.fromEntries(r.gates.map((g: any) => [g.change, g]));
	expect(gates.changed).toMatchObject({ rule: '<= 5', prev_rule: '<= 10', loosens: false });
	expect(gates.new).toMatchObject({ rule: '== 1', prev_rule: null, loosens: false });
	expect(gates.retired).toMatchObject({ rule: null, prev_rule: '<= 10', loosens: true });
	expect(r.areas.sort()).toEqual(
		[
			'access',
			'billing',
			'database migrations',
			'maia mod and worker',
			'workflows and deploy'
		].sort()
	);
	expect(r.quiet).toBe(false);
	expect(r.numbers).toMatchObject({ fix_rounds: 2, reverts: 1 });
	expect(typeof r.numbers.idea_to_proposal_s).toBe('number');

	const q = by(quiet.id);
	expect([q.areas, q.quiet]).toEqual([[], true]);
	// No paths reported: unknown, never "safe".
	const u = by(unknown.id);
	expect([u.areas, u.quiet]).toEqual([null, false]);
});

test('risk areas are classified from paths in one place', async () => {
	const { riskAreas, isQuiet } = await import('../api/ops/release-review');
	expect(riskAreas(['api/config.ts', 'api/services/registry.ts'])).toEqual([
		'secrets and services'
	]);
	expect(riskAreas(['neon.ts', 'cloud/worker.md']).sort()).toEqual([
		'maia mod and worker',
		'workflows and deploy'
	]);
	expect(riskAreas(['src/lib/Board.svelte'])).toEqual([]);
	expect(isQuiet(['gates/a.test.ts', 'api/x.test.ts', 'test/y.ts'])).toBe(true);
	expect(isQuiet(['gates/a.test.ts', 'api/x.ts'])).toBe(false);
	expect(isQuiet([])).toBe(false);
});

test('the sign button shows the staged review', () => {
	// I-291: the card's rules live in release-card.ts; SignRelease.svelte draws them.
	const ui = ['src/lib/SignRelease.svelte', 'src/lib/release-card.ts']
		.map((f) => readFileSync(f, 'utf8'))
		.join('\n');
	for (const word of ['principles', 'loosens', 'areas', 'quiet', 'fix_rounds'])
		expect(ui).toContain(word);
});
