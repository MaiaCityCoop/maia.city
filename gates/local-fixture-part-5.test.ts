// G (I-346, slice 8 of I-311) Tests of part 5 use the one local fixture and the shared fixtures.
// 2026-12-10: these 21 files carried 18 local database starts and 40 hand-written gate
// definitions, CI identities and recording forges (G-352's counts). test/helpers/local.ts useLocal
// is the one fixture and test/helpers/fixtures.ts holds gateDef, claims and recordingForge; G-397
// proves they work. This gate holds the files of part 5 (pr-linked-on-open .. skills-owned) to them.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const PART_5 = [
	'pr-linked-on-open',
	'promote-lands',
	'proposal-shipping',
	'provenance',
	'quality-beside-speed',
	'queued',
	'ratchet-merge-base',
	'reconcile-live',
	'red-main',
	'release-card',
	'release-review',
	'release-signature',
	'required-checks',
	'rules-carrier',
	'runtime-invariants',
	'session-files',
	'skills-grid',
	'skills-owned',
	'snapshot-trust'
].map((f) => `gates/${f}.test.ts`);

// The same patterns gates/arch/test-setup-copies.ts counts.
const COPIES: [RegExp, string][] = [
	[/\bstartLocal\(/, 'starts the local database: use useLocal'],
	[/\bstrength:\s*'/, 'writes a gate definition: use gateDef'],
	[/\bevent:\s*'(?:push|pull_request)'/, 'writes a CI identity: use claims'],
	[/\bcheck:\s*async\b/, 'writes a recording forge: use recordingForge']
];

test('part 5 starts no database and writes no fixture by hand', () => {
	const found = PART_5.flatMap((f) => {
		const text = readFileSync(f, 'utf8');
		return COPIES.filter(([re]) => re.test(text)).map(([, why]) => `${f} ${why}`);
	});
	expect(found).toEqual([]);
});
