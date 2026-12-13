// I-311. Apply the same rule to every tracked test, including future suites.
import { expect, test } from 'bun:test';
import { measure } from '../test/helpers/measure';
import { claims, gateDef, recordingForge, scorePr } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

test('all suites use shared fixtures, scanner discovery and API definitions', () => {
	const result = measure('test-setup-copies');
	expect(result.log).toBe('');
	expect(result.count).toBe(0);
});

const { run, ci, sql, ctx, actors } = useLocal('local-fixture');

test('useLocal runs ops as its actor, billing as the only CI identity, and SQL on its own database', async () => {
	const { id } = await run('intent.create', { title: 'Fixture' });
	const [row] = await sql('SELECT title FROM intent WHERE id = $1', [id]);
	expect(row.title).toBe('Fixture');
	expect(ctx.user).toEqual(actors.admin);
	await expect(run('intent.create', { title: 'No' }, actors.traveler)).rejects.toThrow();
	await run('intent.update', { intent: id, pr_number: 4242 });
	const g = await run('gate.define', {
		...gateDef('gates/fixture.test.ts'),
		intent: id
	});
	expect(g.def_hash).toMatch(/^[0-9a-f]{64}$/);
	await expect(
		ci('gate.report', { gate_id: g.id, def_hash: g.def_hash, value: 1 })
	).rejects.toThrow('unknown_op');
	expect(await sql('SELECT pass FROM verdict WHERE gate_id=$1', [g.id])).toEqual([]);
});

test('claims and recordingForge say what a hand-written one said', async () => {
	const main = claims.main('a'.repeat(40));
	expect(main).toMatchObject({ pr: null, branch: 'main' });
	expect(main.event).toBe('push');
	expect(claims.main().runner).toBe('billing');
	const r = recordingForge({ openPr: async () => 77 });
	const c = scorePr('Scores');
	expect(await r.forge.openPr(c)).toBe(77);
	expect('check' in r.forge).toBe(false);
	const input = {
		snapshot: '1',
		candidate: 'a'.repeat(40),
		manifest: 'b'.repeat(64)
	};
	expect(await r.forge.dispatch(input)).toBe('1');
	expect(r.posted).toEqual([c]);
	expect(r.dispatched).toEqual([input]);
	await expect(r.forge.openPulls()).rejects.toThrow('Unexpected Forge call');
	r.refuse('no');
	await expect(r.forge.openPr(c)).rejects.toThrow('no');
});
