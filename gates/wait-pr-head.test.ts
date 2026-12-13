import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);

import type { PrSnapshot } from '../api/shared';
import { waitPr } from '../scripts/wait-pr';
function snapshot(head: string, revision: PrSnapshot['revision']): PrSnapshot {
	return {
		head_sha: head,
		revision,
		facts: { base: 'main', conflict: false, review: false, queued: false, checks: [] }
	};
}
function deps(answers: (PrSnapshot | null)[]) {
	let time = 1_000_000;
	const d = {
		dir: mkdtempSync(join(tmpdir(), 'maia-wait-head-')),
		calls: 0,
		now: () => time,
		read: () => answers[Math.min(d.calls++, answers.length - 1)],
		sleep: async (ms: number) => void (time += ms),
		deadlineMs: 60 * 60_000
	};
	return d;
}

test('only the pushed head can settle, regardless of earlier results', async () => {
	const d = deps([snapshot(OLD, 'failed'), snapshot(NEW, 'checking'), snapshot(NEW, 'verified')]);
	expect(await waitPr(441, { ...d, head: NEW })).toMatchObject({ head: NEW, state: 'verified' });
	expect(d.calls).toBe(3);
});

test('a fresh cached answer for another commit is ignored', async () => {
	const d = deps([snapshot(NEW, 'verified')]);
	const path = join(d.dir, 'maia-pr-441.json');
	writeFileSync(path, JSON.stringify({ at: d.now(), snapshot: snapshot(OLD, 'failed') }));
	expect((await waitPr(441, { ...d, head: NEW })).head).toBe(NEW);
	expect(d.calls).toBe(1);
	expect(JSON.parse(readFileSync(path, 'utf8')).snapshot.head_sha).toBe(NEW);
});

test('missing evidence, a closed PR, dependencies and advisory passes cannot turn green', async () => {
	const empty = snapshot(NEW, null);
	empty.facts.checks = [{ name: 'verified', state: 'passed' }];
	const d = deps([
		empty,
		null,
		snapshot(NEW, 'blocked'),
		snapshot(NEW, 'ready'),
		snapshot(NEW, 'failed')
	]);
	expect(await waitPr(441, { ...d, head: NEW })).toMatchObject({ head: NEW, state: 'failed' });
	expect(d.calls).toBe(5);
	for (const value of [null, empty, snapshot(NEW, 'blocked'), snapshot(NEW, 'checking')])
		await expect(waitPr(441, { ...deps([value]), deadlineMs: 1 })).rejects.toThrow();
});

test('wait for the local HEAD or pin the first head, never follow a later push', async () => {
	expect(readFileSync('scripts/wait-pr.ts', 'utf8')).toMatch(/rev-parse/);
	const d = deps([snapshot(OLD, 'checking'), snapshot(NEW, 'verified'), snapshot(OLD, 'conflict')]);
	expect(await waitPr(441, d)).toMatchObject({ head: OLD, state: 'failed' });
	expect(d.calls).toBe(3);
});
