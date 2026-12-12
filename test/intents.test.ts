// Intents and the universal entities they reference, through the ops registry.
import { expect, test } from 'bun:test';
import { activeGate } from './helpers/active-gate';
import { b64, gateDef } from './helpers/fixtures';
import { actors, useLocal } from './helpers/local';

// An admin's agent, without a session: what these ops were written against.
const admin = { ...actors.admin, agent: true };
const traveler = actors.traveler;
const { run, ctx, sql } = useLocal('intents', { as: admin });
const GUIDELINE = 'guideline';

test('BLAKE3 matches the official test vector', async () => {
	const { blobHash } = await import('../api/ops/blob-store');
	expect(blobHash(new Uint8Array())).toBe(
		'af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262'
	);
});

test('an intent gathers todos, artifacts, trace and gates; moves are traced', async () => {
	const { id } = await run('intent.create', {
		title: 'Intent schema',
		description: 'One SSOT for every intent.',
		goal: '## Goal\nShip it.\n\n## First principles\nOne table, no copies.',
		research: 'Long notes.'
	});
	const { name } = await run('intent.get', { intent: id });
	expect(name).toMatch(/^I-\d+$/);

	await run('todo.add', { intent: name, title: 'Write the migration' });
	await run('artifact.add', {
		intent: id,
		kind: 'article',
		title: 'Redesigning source control',
		url: 'https://www.anthropic.com/research/redesigning-source-control'
	});
	const { hash } = await run('blob.put', {
		base64: Buffer.from('research dump').toString('base64'),
		contentType: 'text/markdown'
	});
	expect(
		(await run('blob.put', { base64: Buffer.from('research dump').toString('base64') })).hash
	).toBe(hash);
	await run('artifact.add', { intent: id, kind: 'file', title: 'dump.md', blob_hash: hash });
	await run('trace.append', {
		intent: id,
		kind: 'decided',
		title: 'Gates stand alone',
		description: 'Many intents share them',
		summary: 'Tried owning gates per intent first; most rules are global.',
		artifacts: [
			{ kind: 'article', title: 'Notes', url: 'https://example.com/notes' },
			{
				kind: 'code',
				title: 'PGlite',
				url: 'https://github.com/electric-sql/pglite'
			}
		]
	});
	const gate = await run(
		'gate.define',
		gateDef('gates/migrations.test.ts', {
			title: 'Migrations apply on PGlite',
			source: { base64: b64('test') }
		})
	);
	const guide = await activeGate(
		admin,
		gateDef('gates/ops.md', {
			title: 'Every query and mutation is an op',
			runner: 'review',
			strength: GUIDELINE,
			scope: 'global',
			source: { base64: b64('Every query is an op') }
		})
	);
	await run('intent.require', { intent: id, gate: gate.id });
	await run('intent.move', { intent: id, state: 'defined', why: 'Gates written' });

	const full = await run('intent.get', { intent: name });
	expect(full.state).toBe('defined');
	expect(full.todos.map((t: { title: string }) => t.title)).toEqual(['Write the migration']);
	expect(full.artifacts).toHaveLength(2);
	expect(full.artifacts[1].blob_size).toBe(13);
	expect(full.trace.map((t: { kind: string }) => t.kind)).toEqual(['state', 'decided']);
	expect(full.trace[0].title).toBe('idea -> defined');
	expect(full.trace[0].description).toBe('Gates written');
	expect(full.trace[1].summary).toContain('most rules are global');
	expect(full.trace[1].artifacts.map((r: { kind: string }) => r.kind)).toEqual(['article', 'code']);
	expect(full.trace[1].artifacts[1].url).toContain('electric-sql/pglite');
	expect(
		full.gates.map((g: { title: string; required: boolean }) => [g.title, g.required])
	).toEqual(
		expect.arrayContaining([
			['Migrations apply on PGlite', true],
			['Every query and mutation is an op', false]
		])
	);

	const listed = await run('intent.list');
	expect(listed.find((i: { id: string }) => i.id === id).gates).toBe(1);
	const { url } = await run('blob.url', { hash });
	expect(url).toContain('blobs');
});

test('artifacts need exactly one target; travelers have no access', async () => {
	const { id } = await run('intent.create', { title: 'Guarded' });
	await expect(
		run('artifact.add', {
			intent: id,
			kind: 'doc',
			title: 'Two targets',
			url: 'https://example.com',
			blob_hash: 'f'.repeat(64)
		})
	).rejects.toThrow(/exactly one/);
	await expect(run('intent.get', { intent: id }, traveler)).rejects.toThrow('forbidden');
	await expect(run('intent.list', {}, traveler)).rejects.toThrow('forbidden');
	await expect(
		run('trace.append', { intent: id, kind: 'note', title: 'x' }, traveler)
	).rejects.toThrow('forbidden');
	await expect(run('trace.append', { intent: id, kind: 'state', title: 'x' })).rejects.toThrow(
		/bad_input/
	);
});

test('a rejected transition trace rolls back the state change and claim release', async () => {
	const { moveIntent } = await import('../api/ops/intent-state');
	const { id } = await run('intent.create', { title: 'Atomic transition', state: 'working' });
	await run('intent.claim', { intent: id });
	await sql(
		"ALTER TABLE trace ADD CONSTRAINT reject_transition CHECK(description <> 'fail this transition')"
	);
	try {
		await expect(
			moveIntent(ctx, id, 'working', 'archived', 'fail this transition')
		).rejects.toThrow('reject_transition');
	} finally {
		await sql('ALTER TABLE trace DROP CONSTRAINT reject_transition');
	}
	const detail = await run('intent.get', { intent: id });
	expect(detail.state).toBe('working');
	expect(detail.claim).not.toBeNull();
});
