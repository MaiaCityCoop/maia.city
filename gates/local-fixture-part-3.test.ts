// G (I-344, slice 6 of I-311) Part 3 of the tests use the one local fixture and the shared
// fixtures. 2026-12-10: of these 21 files, 20 started the local database themselves and 9 wrote
// gate definitions, CI identities or recording forges by hand (15 copies). They now use useLocal
// (test/helpers/local.ts) and gateDef, claims and recordingForge (test/helpers/fixtures.ts).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const PART_3 = [
	'intent-changes',
	'intent-progress-own-tree',
	'intent-progress',
	'job-runs',
	'judge-trust',
	'live-auto-merge',
	'live-guards',
	'maia-archive',
	'maia-brain-full',
	'maia-brain',
	'maia-busy',
	'maia-gate-questions',
	'maia-grounded',
	'maia-honest',
	'maia-images',
	'maia-one-turn',
	'maia-update',
	'maia-voice',
	'main-measures-all'
].map((n) => `gates/${n}.test.ts`);

// The same patterns gates/arch/test-setup-copies.ts counts.
const COPIES: [RegExp, string][] = [
	[/\bstartLocal\(/, 'starts the local database: use useLocal'],
	[/\bstrength:\s*'/, 'writes a gate definition: use gateDef'],
	[/\bevent:\s*'(?:push|pull_request)'/, 'writes a CI identity: use claims'],
	[/\bcheck:\s*async\b/, 'writes a recording forge: use recordingForge']
];

test('part 3 starts no database and writes no fixture by hand', () => {
	const found = PART_3.flatMap((f) => {
		const text = readFileSync(f, 'utf8');
		return COPIES.filter(([re]) => re.test(text)).map(([, why]) => `${f} ${why}`);
	});
	expect(found).toEqual([]);
});
