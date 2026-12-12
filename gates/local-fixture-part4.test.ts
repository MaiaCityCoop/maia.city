// G (I-345, slice 7 of I-311) Tests of part 4 (mcp-briefing .. pr-link-holder) use the one local
// fixture and the shared fixtures. 2026-12-10 on main 8469725 these 21 files started the local
// database themselves 36 times and wrote 31 gate definitions, CI identities or recording forges by
// hand. test/helpers/local.ts useLocal (startTestLocal outside bun:test) is the one fixture and
// test/helpers/fixtures.ts holds gateDef, claims and recordingForge; gates/local-fixture.test.ts
// proves they work.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const PART_4 = [
	'gates/mcp-briefing.test.ts',
	'gates/mcp-instructions.test.ts',
	'gates/mod-rules.test.ts',
	'gates/never-silent.test.ts',
	'gates/next-measures.test.ts',
	'gates/next-stage-fast.test.ts',
	'gates/no-card-backwards.test.ts',
	'gates/no-direct-activation.test.ts',
	'gates/no-gate-drop.test.ts',
	'gates/no-record-copies.test.ts',
	'gates/one-builder.test.ts',
	'gates/one-trace.test.ts',
	'gates/open-work.test.ts',
	'gates/overlaps.test.ts',
	'gates/own-version-measured.test.ts',
	'gates/pipeline-watch.test.ts',
	'gates/pr-link-holder.test.ts'
];

// The same patterns gates/arch/test-setup-copies.ts counts.
const COPIES: [RegExp, string][] = [
	[/\bstartLocal\(/, 'starts the local database: use useLocal'],
	[/\bstrength:\s*'/, 'writes a gate definition: use gateDef'],
	[/\bevent:\s*'(?:push|pull_request)'/, 'writes a CI identity: use claims'],
	[/\bcheck:\s*async\b/, 'writes a recording forge: use recordingForge']
];

test('part 4 starts no database and writes no fixture by hand', () => {
	const found = PART_4.flatMap((f) => {
		const text = readFileSync(f, 'utf8');
		return COPIES.filter(([re]) => re.test(text)).map(([, why]) => `${f} ${why}`);
	});
	expect(found).toEqual([]);
});
