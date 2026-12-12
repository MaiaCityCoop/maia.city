// I-50, I-192: an artifact is a file we store or a link elsewhere, nothing else. An intent or a
// gate is named with an about link; our own repository's commits, PRs, branches and paths are
// fields where they belong (a verdict's commit_sha, an intent's pr_number, branch and
// merge_sha). Nothing makes an artifact row for them: not the judge on a PR verdict, not the
// maia mod on gh pr create, not artifact.add or trace.append, and the database refuses one.
import { expect, test } from 'bun:test';

import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { b64, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-res', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { run, ctx, sql } = useLocal('res', { as: admin });

const count = async () => (await run('artifact.library')).length as number;

test('artifact.add takes no commit, PR, branch, path or intent, and needs a url or a blob', async () => {
	const i = await run('intent.create', { title: 'Files and links only' });
	const other = await run('intent.create', { title: 'Not an artifact' });
	for (const r of [
		{ kind: 'commit', title: 'Fix', url: 'https://example.com/c' },
		{ kind: 'pr', title: 'PR #7', url: 'https://example.com/p' },
		{ kind: 'branch', title: 'Branch', url: 'https://example.com/b' },
		{ kind: 'path', title: 'Migration', url: 'https://example.com/m' },
		{ kind: 'intent', title: 'Other', target_id: other.id },
		{ kind: 'file', title: 'A repo file', locator: 'api/ops/snapshot.ts' },
		{ kind: 'doc', title: 'Nothing to open' },
		{ kind: 'doc', title: 'PR 7', url: 'https://github.com/MaiaCityCoop/maia.city/pull/7' },
		{ kind: 'other', title: 'CI', url: 'https://github.com/maiacitycoop/maia.city/actions/runs/1' }
	])
		await expect(run('artifact.add', { intent: i.id, ...r })).rejects.toThrow(/bad_input/);
	expect(await count()).toBe(0);
});

test('trace.append takes no commit artifact either', async () => {
	const i = await run('intent.create', { title: 'Trace without git rows' });
	await expect(
		run('trace.append', {
			intent: i.id,
			kind: 'tested',
			title: 'Measured',
			artifacts: [{ kind: 'commit', title: 'Measured commit', url: 'https://example.com/c' }]
		})
	).rejects.toThrow(/bad_input/);
	expect(await count()).toBe(0);
});

test('files and links are artifacts; an intent is named with about', async () => {
	const i = await run('intent.create', { title: 'Keeps its links' });
	const other = await run('intent.create', { title: 'Related' });
	const { hash } = await run('blob.put', { base64: Buffer.from('hi').toString('base64') });
	await run('artifact.add', { intent: i.id, kind: 'file', title: 'notes.txt', blob_hash: hash });
	await run('artifact.add', {
		intent: i.id,
		kind: 'article',
		title: 'Spec',
		url: 'https://example.com/spec'
	});
	await run('trace.append', {
		intent: i.id,
		kind: 'note',
		title: 'Builds on it',
		about: [other.id]
	});
	const got = await run('intent.get', { intent: i.id });
	expect(got.artifacts.map((a: { kind: string }) => a.kind).sort()).toEqual(['article', 'file']);
	expect((await run('intent.get', { intent: other.id })).referenced_by[0].id).toBe(i.id);
});

test('the database holds only files and links', async () => {
	const insert = (kind: string, url: string | null, blob: string | null) =>
		sql(`INSERT INTO artifact (id, kind, title, url, blob_hash) VALUES ($1, $2, 't', $3, $4)`, [
			crypto.randomUUID(),
			kind,
			url,
			blob
		]);
	await expect(insert('intent', 'https://example.com/x', null)).rejects.toThrow();
	await expect(insert('pr', 'https://example.com/x', null)).rejects.toThrow();
	await expect(insert('doc', null, null)).rejects.toThrow();
	const cols = await sql(
		`SELECT column_name FROM information_schema.columns WHERE table_name = 'artifact'`
	);
	expect(cols.map((c) => c.column_name)).not.toContain('target_id');
	expect(cols.map((c) => c.column_name)).not.toContain('locator');
	expect(
		await sql(`SELECT 1 FROM information_schema.tables WHERE table_name = 'resource'`)
	).toEqual([]);
});

test('a historical failure is read from the trace naming its commit, without an artifact row', async () => {
	const before = await count();
	const intent = await run('intent.create', { title: 'Judged' });
	await run('intent.update', { intent: intent.id, pr_number: 5050 });
	const g = await activeGate(
		admin,
		gateDef('gates/holds.test.ts', { title: 'Holds', source: { base64: b64('// holds') } })
	);
	const sha = 'c'.repeat(40);
	await (
		await import('../api/ops/intents')
	).appendTrace(ctx, {
		about: [intent.id],
		kind: 'measured',
		title: 'Historical gate failure',
		summary: 'Measured commit ' + sha,
		outcome: 'fail',
		data: { gate: g.id, sha }
	});
	const measured = (await run('intent.get', { intent: intent.id })).trace.find(
		(t: { kind: string }) => t.kind === 'measured'
	);
	expect(measured.artifacts).toEqual([]);
	expect(`${measured.description} ${measured.summary}`).toContain(sha);
	expect(await count()).toBe(before);
});
