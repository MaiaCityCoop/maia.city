// G (I-75) Artifact counts tell the truth. 2026-12-07 the dashboard said 5830 files stored: every
// blob was counted. Now the dashboard counts artifacts by what they point at (a stored file or a
// link, I-192) with the one rule the Artifacts page groups by; there is no commit/PR/path group (I-50).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { useLocal } from '../test/helpers/local';

const b64 = (s: string) => Buffer.from(s).toString('base64');
const { run } = useLocal('gate-counts');

test('stored blobs that are no artifact are not counted; files and links match the page', async () => {
	// A leftover: a blob nobody made an artifact of.
	await run('blob.put', { base64: b64('a run log'), contentType: 'text/plain' });

	const { hash } = await run('blob.put', { base64: b64('# notes'), contentType: 'text/markdown' });
	await run('artifact.add', { kind: 'file', title: 'notes.md', blob_hash: hash });
	await run('artifact.add', { kind: 'article', title: 'An article', url: 'https://example.com/a' });
	await run('artifact.add', { kind: 'video', title: 'A talk', url: 'https://example.com/v' });

	const summary = await run('dashboard.summary');
	expect(summary.artifacts).toEqual({ file: 1, link: 2 });
	expect(summary.blobs).toBeUndefined();

	// The same rule as the Artifacts page.
	const { artifactGroup } = await import('../api/shared');
	const page: Record<string, number> = {};
	for (const r of await run('artifact.library'))
		page[artifactGroup(r)] = (page[artifactGroup(r)] ?? 0) + 1;
	expect(page).toEqual(summary.artifacts);
});

test('no commits, PRs, paths group is left on the dashboard or the Artifacts page', () => {
	const read = (f: string) => readFileSync(new URL(`../src/lib/${f}`, import.meta.url), 'utf8');
	const dashboard = read('Dashboard.svelte');
	expect(dashboard).not.toMatch(/commits, PRs, paths/i);
	expect(dashboard).not.toMatch(/\.blobs\b/);
	expect(read('ArtifactLibrary.svelte')).not.toMatch(/commits, PRs, paths/i);
	expect(
		readFileSync(new URL('../api/shared/artifact-group.ts', import.meta.url), 'utf8')
	).not.toMatch(/'git'/);
});
