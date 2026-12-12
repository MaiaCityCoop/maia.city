// G (I-347, slice 9 of I-311) Part 6 of the tests use the one local fixture and the shared
// fixtures. 2026-12-10, main 8469725: each of these 23 files started the local database itself and
// 14 of them wrote gate definitions, CI identities or recording forges by hand (42 copies).
// test/helpers/local.ts useLocal and test/helpers/fixtures.ts replace them; gates/local-fixture
// proves the fixtures themselves work.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const PART_6 = [
	'gates/skills.test.ts',
	'gates/stall-sweep.test.ts',
	'gates/states-from-git.test.ts',
	'gates/stories-actor.test.ts',
	'gates/throughput.test.ts',
	'gates/upkeep-actors.test.ts',
	'gates/uuid-identity.test.ts',
	'gates/verdict-inputs.test.ts',
	'gates/waiting-reason.test.ts',
	'gates/worker-tasks.test.ts',
	'gates/workflows-retired.test.ts',
	'gates/zernio-webhook.test.ts',
	'test/contract.test.ts',
	'test/gates.test.ts',
	'test/intents.test.ts',
	'test/judge.test.ts',
	'test/library.test.ts',
	'test/mcp.test.ts',
	'test/paged-lists.test.ts',
	'test/runner.test.ts',
	'test/snapshot-admission.test.ts',
	'test/snapshot-arrivals.test.ts',
	'test/snapshot-recovery.test.ts',
	'test/snapshot-sign.test.ts'
];

// The same patterns gates/arch/test-setup-copies.ts counts.
const COPIES: [RegExp, string][] = [
	[/\bstartLocal\(/, 'starts the local database: use useLocal'],
	[/\bstrength:\s*'/, 'writes a gate definition: use gateDef'],
	[/\bevent:\s*'(?:push|pull_request)'/, 'writes a CI identity: use claims'],
	[/\bcheck:\s*async\b/, 'writes a recording forge: use recordingForge']
];

test('part 6 starts no database and writes no fixture by hand', () => {
	const found = PART_6.flatMap((f) => {
		const text = readFileSync(f, 'utf8');
		return COPIES.filter(([re]) => re.test(text)).map(([, why]) => `${f} ${why}`);
	});
	expect(found).toEqual([]);
});
