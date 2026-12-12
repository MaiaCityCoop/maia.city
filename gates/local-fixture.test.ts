// G (I-342, slice 4 of I-311) Tests use one local fixture and the shared fixtures. 2026-12-10: 118
// test files started the local database themselves and 91 wrote gate definitions, CI identities or
// recording forges by hand, each a copy that drifted. test/helpers/local.ts useLocal is the one
// fixture and test/helpers/fixtures.ts holds gateDef, claims and recordingForge. This gate holds
// the files of part 1 (actor-engine .. delegate-waits) to them, and proves the fixtures work.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { claims, gateDef, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const PART_1 = [
	'gates/actor-engine.test.ts',
	'gates/actor-sim.test.ts',
	'gates/ai-gateway.test.ts',
	'gates/artifact-counts.test.ts',
	'gates/artifact-ingest.test.ts',
	'gates/artifacts-files-links.test.ts',
	'gates/avenmaia-scope.test.ts',
	'gates/billing-citizen.test.ts',
	'gates/billing-mirror.test.ts',
	'gates/billing-webhooks.test.ts',
	'gates/billing.test.ts',
	'gates/board-flow.test.ts',
	'gates/brain-briefs.test.ts',
	'gates/brain-skill.test.ts',
	'gates/brain/recall-hit-rate.ts',
	'gates/ci-once.test.ts',
	'gates/claim-brief-small.test.ts',
	'gates/cloud-worker-fire.test.ts',
	'gates/cloud-worker.test.ts',
	'gates/content-publish.test.ts',
	'gates/decisions.test.ts',
	'gates/delegate-waits.test.ts'
];

// The same patterns gates/arch/test-setup-copies.ts counts.
const COPIES: [RegExp, string][] = [
	[/\bstartLocal\(/, 'starts the local database: use useLocal'],
	[/\bstrength:\s*'/, 'writes a gate definition: use gateDef'],
	[/\bevent:\s*'(?:push|pull_request)'/, 'writes a CI identity: use claims'],
	[/\bcheck:\s*async\b/, 'writes a recording forge: use recordingForge']
];

test('part 1 starts no database and writes no fixture by hand', () => {
	const found = PART_1.flatMap((f) => {
		const text = readFileSync(f, 'utf8');
		return COPIES.filter(([re]) => re.test(text)).map(([, why]) => `${f} ${why}`);
	});
	expect(found).toEqual([]);
});

const { run, ci, sql, ctx, actors } = useLocal('local-fixture');

test('useLocal runs ops as its actor, CI ops as a push to main, and SQL on its own database', async () => {
	const { id } = await run('intent.create', { title: 'Fixture' });
	const [row] = await sql('SELECT title FROM intent WHERE id = $1', [id]);
	expect(row.title).toBe('Fixture');
	expect(ctx.user).toEqual(actors.admin);
	await expect(run('intent.create', { title: 'No' }, actors.traveler)).rejects.toThrow();
	await run('intent.update', { intent: id, pr_number: 4242 });
	const g = await run('gate.define', { ...gateDef('gates/fixture.test.ts'), intent: id });
	expect(g.def_hash).toMatch(/^[0-9a-f]{64}$/);
	await ci('gate.report', { gate_id: g.id, def_hash: g.def_hash, value: 1 }, claims.pr(4242));
	const [v] = await sql('SELECT pass FROM verdict WHERE gate_id = $1', [g.id]);
	expect(v.pass).toBe(true);
});

test('claims and recordingForge say what a hand-written one said', async () => {
	expect(claims.main('a'.repeat(40))).toMatchObject({ pr: null, branch: 'main', event: 'push' });
	expect(claims.pr(7)).toMatchObject({ pr: 7, ref: 'refs/pull/7/merge', event: 'pull_request' });
	const r = recordingForge();
	const c = { sha: 'a', name: 'n', conclusion: 'success' as const, title: 't', summary: 's' };
	await r.forge.check(c);
	const input = { snapshot: '1', candidate: 'a'.repeat(40), manifest: 'b'.repeat(64) };
	expect(await r.forge.dispatch?.(input)).toBe('1');
	expect(r.posted).toEqual([c]);
	expect(r.dispatched).toEqual([input]);
	r.refuse('no');
	await expect(r.forge.check(c)).rejects.toThrow('no');
});
