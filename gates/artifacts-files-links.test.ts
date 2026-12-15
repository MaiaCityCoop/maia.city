// I-50, I-192: an artifact is a file we store or a link elsewhere, nothing else. Our own
// repository's commits, PRs, branches and paths are no artifacts: artifact.add refuses them, and the
// database refuses one.
import { expect, test } from 'bun:test';

import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-res', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { run, sql } = useLocal('res', { as: admin });

const count = async () => (await run('artifact.library')).length as number;

test('artifact.add takes no commit, PR, branch or path, and needs a url or a blob', async () => {
	for (const r of [
		{ kind: 'commit', title: 'Fix', url: 'https://example.com/c' },
		{ kind: 'pr', title: 'PR #7', url: 'https://example.com/p' },
		{ kind: 'branch', title: 'Branch', url: 'https://example.com/b' },
		{ kind: 'path', title: 'Migration', url: 'https://example.com/m' },
		{ kind: 'file', title: 'A repo file', locator: 'api/ops/actors.ts' },
		{ kind: 'doc', title: 'Nothing to open' },
		{ kind: 'doc', title: 'PR 7', url: 'https://github.com/MaiaCityCoop/maia.city/pull/7' },
		{ kind: 'other', title: 'CI', url: 'https://github.com/maiacitycoop/maia.city/actions/runs/1' }
	])
		await expect(run('artifact.add', r)).rejects.toThrow(/bad_input/);
	expect(await count()).toBe(0);
});

test('files and links are artifacts', async () => {
	const { hash } = await run('blob.put', { base64: Buffer.from('hi').toString('base64') });
	await run('artifact.add', { kind: 'file', title: 'notes.txt', blob_hash: hash });
	await run('artifact.add', { kind: 'article', title: 'Spec', url: 'https://example.com/spec' });
	const kinds = (await run('artifact.library')).map((a: { kind: string }) => a.kind).sort();
	expect(kinds).toEqual(['article', 'file']);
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
