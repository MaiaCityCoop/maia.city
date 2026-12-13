import { seedVerdict } from '../test/helpers/historical';
// G (I-75) Artifact counts tell the truth. 2026-12-07 the dashboard said 5830 files stored: every
// blob was counted, and they were gate run logs and gate sources; artifact files were 0. Its 55
// links and 21 'commits, PRs, paths' disagreed with the Artifacts page (67 links, 0). Now the
// dashboard counts artifacts by what they point at (a stored file or a link, I-192) with the one
// rule the Artifacts page groups by; there is no commit/PR/path group (I-50) and no intent group. The judge
// keeps a run log only for a failing verdict (Samuel, 2026-12-07); the gate page opens it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { activeGate } from '../test/helpers/active-gate';
import { b64, claims, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { run, ctx, actors } = useLocal('gate-counts');
const admin = actors.admin;
const push = claims.main('b'.repeat(40), { runId: 'r1' });

test('stored blobs that are no artifact are not counted; files and links match the page', async () => {
	// Leftovers: a gate source and a blob nobody made an artifact of (like a run log).
	await run(
		'gate.define',
		gateDef('gates/leftover.test.ts', {
			title: 'counts leftover',
			source: { base64: b64('// a gate source') }
		})
	);
	await run('blob.put', { base64: b64('a run log'), contentType: 'text/plain' });

	const { id: intent } = await run('intent.create', { title: 'Counts' });
	const { hash } = await run('blob.put', { base64: b64('# notes'), contentType: 'text/markdown' });
	await run('artifact.add', { intent, kind: 'file', title: 'notes.md', blob_hash: hash });
	await run('artifact.add', {
		intent,
		kind: 'article',
		title: 'An article',
		url: 'https://example.com/a'
	});
	await run('artifact.add', {
		intent,
		kind: 'video',
		title: 'A talk',
		url: 'https://example.com/v'
	});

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

test('historical failure logs open from the gate page and passing verdicts have no stored log', async () => {
	const g = await activeGate(
		admin,
		gateDef('gates/logs.test.ts', {
			title: 'counts logs',
			source: { base64: b64('// logs gate') }
		})
	);
	const report = (value: number, log: string) =>
		seedVerdict(ctx, { gate_id: g.id, def_hash: g.def_hash, value, log }, push);
	await report(1, 'all 3 tests passed');
	await report(0, 'expected 1, got 0');
	const { verdicts } = await run('gate.get', { id: g.id });
	const failed = verdicts.find((v: { pass: boolean }) => !v.pass);
	const passed = verdicts.find((v: { pass: boolean }) => v.pass);
	expect(passed.log_hash).toBeNull();
	// The passing run's log was never stored.
	const { blake3 } = await import('@noble/hashes/blake3.js');
	const { bytesToHex } = await import('@noble/hashes/utils.js');
	const passHash = bytesToHex(blake3(new TextEncoder().encode('all 3 tests passed')));
	await expect(run('blob.text', { hash: passHash })).rejects.toThrow(/not_found/);
	expect((await run('blob.text', { hash: failed.log_hash })).text).toBe('expected 1, got 0');
	const view = readFileSync(new URL('../src/lib/GateView.svelte', import.meta.url), 'utf8');
	expect(view).toMatch(/log_hash/);
	expect(view).toMatch(/blob\.text/);
});
