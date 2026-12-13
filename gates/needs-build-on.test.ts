// G (I-367) A slice waits only for code it builds on. 2026-12-10, Samuel: too many intents sat in
// Waiting because slicing workers chained slices that only edit the same files (I-339 > I-340 >
// I-341). A need is code the slice calls, imports, extends or removes that is not on the verified base yet; a
// shared file is only a merge, and live heals conflicts in minutes (I-259). So the rule is written
// where every setter of a need reads it:
//   - cloud/worker.md, where a worker defines an intent and splits it into slices;
//   - the intent.needs op's description, which every session reads before it sets a need.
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
	expect(worker).toMatch(/run in parallel and merge origin\/main when they conflict/);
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
