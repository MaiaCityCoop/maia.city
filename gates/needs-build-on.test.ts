// Independent edits may share files. Live names the cumulative base for conflict resolution.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';

const worker = readFileSync('cloud/worker.md', 'utf8').replace(/\s+/g, ' ');

test('the worker sets a need only for code a slice builds on, never for a shared file', () => {
	expect(worker).toContain('`intent.needs`');
	expect(worker).toMatch(
		/calls, imports, extends or removes code that is not on the verified base yet/
	);
	expect(worker).toMatch(/never for touching the same files/);
	expect(worker).toContain('Independent changes run in parallel');
	expect(worker).toContain('Resolve conflicts against the latest verified commit from Live');
	expect(worker).toContain('`delivery_base`');
	expect(worker).toContain('start new branches at its exact `verified` commit');
	expect(worker).toContain('Fetch `refs/heads/maia/snapshots/<snapshot>`');
	expect(worker).toContain(
		'For an initial base without a snapshot, fetch main and check the same equality'
	);
	expect(worker).toContain('`git rev-parse FETCH_HEAD` matches `verified`');
	expect(worker).toContain('Stop on a missing object or mismatch');
	expect(worker).not.toMatch(/merge origin\/main/i);
});

useLocal('gate-needs-build-on');
let description = '';

beforeAll(async () => {
	const { ops } = await import('../api/ops');
	description = ops.find((o) => o.name === 'intent.needs')?.description ?? '';
});

test("intent.needs's description, as every session reads it, says the same in one line", () => {
	expect(description).toMatch(
		/calls, imports, extends or removes .*not on the verified base yet.*same files is never a need/
	);
});
