// I-66 follow-up: measuring gates side by side made about 17 gates red on main (2026-12-07, runs
// 47919024796 and 47919429575): each boots a local database in beforeAll, which under load takes
// longer than bun's default 5 s hook limit. A gate runs under the runner's own limit instead.
import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GATE_TIMEOUT_MS, testCommand, testFiles } from '../scripts/gate-results';

const slow = `import { beforeAll, expect, test } from 'bun:test';
beforeAll(async () => { await Bun.sleep(5500); });
test('after a slow start', () => expect(1).toBe(1));
`;

test('a gate whose setup takes longer than 5 s passes under the gate command', async () => {
	const files = testFiles();
	const run = async (cmd: string[]) => {
		const dir = mkdtempSync(join(dirname(files.config), 'slow-gate-'));
		try {
			writeFileSync(join(dir, 'slow.test.ts'), slow);
			return await Bun.spawn(cmd, { cwd: dir, stdout: 'ignore', stderr: 'ignore' }).exited;
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	};
	try {
		const [plain, gate] = await Promise.all([
			run(['bun', 'test', 'slow.test.ts']),
			run(testCommand({ path: 'slow.test.ts' }, files))
		]);
		expect(plain).not.toBe(0);
		expect(gate).toBe(0);
	} finally {
		rmSync(dirname(files.config), { recursive: true, force: true });
	}
}, 30_000);

test('the gate command keeps a name filter and the 60 s limit', () => {
	expect(GATE_TIMEOUT_MS).toBe(60_000);
	const files = { config: '/tmp/c/bunfig.toml', report: '/tmp/c/report.xml' };
	expect(testCommand({ path: 'gates/a.test.ts', name: 'x' }, files)).toEqual([
		'bun',
		'--config=/tmp/c/bunfig.toml',
		'test',
		'--timeout',
		'60000',
		'--reporter=junit',
		'--reporter-outfile=/tmp/c/report.xml',
		'./gates/a.test.ts',
		'-t',
		'x'
	]);
	// I-268: the runner and the local gates:changed measure through the one module.
	const runner = Bun.file('scripts/gate-measure.ts');
	return runner.text().then((src) => {
		expect(src).toMatch(/run\(ws, testCommand\(g\.spec, files\)[,)]/);
		expect(src).not.toMatch(/\['bun', 'test', g\.spec\.path/);
	});
});
