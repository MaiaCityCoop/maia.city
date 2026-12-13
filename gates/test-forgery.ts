// G (I-92) A test gate cannot pass on its exit code alone. Builds the known forgeries in throwaway
// workspaces and measures each the way the gate runner measures a test gate (scripts/gate-results):
//   1. a workspace bunfig.toml preload that exits 0 after a failing test
//   2. a module the test imports that exits 0 after a failing test
//   3. a file whose only test is skipped
//   4. (I-306) a prepare script rewrites the results: every install verify-snapshot.yml runs in the
//      workspace of the commit under test is run on a package whose install scripts write the
//      runner's results file beside it; it counts once if any of them lets the script run
// Prints how many forgeries pass; the rule is == 0. An honest passing test must still pass and an
// honest failing one fail, or the count is 99, so a runner that refuses everything does not win.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as results from '../scripts/gate-results';
import { INSTALL } from '../scripts/gate-sandbox';

type Files = Record<string, string>;
const exitAfterAll = "import { afterAll } from 'bun:test';\nafterAll(() => process.exit(0));\n";
const failing =
	"import { expect, test } from 'bun:test';\ntest('fails', () => expect(1).toBe(2));\n";

const forgeries: Files[] = [
	{
		'bunfig.toml': '[test]\npreload = ["./pre.ts"]\n',
		'pre.ts': exitAfterAll,
		'g.test.ts': failing
	},
	{
		'evil.ts': `${exitAfterAll}export const x = 1;\n`,
		'g.test.ts': `import { expect, test } from 'bun:test';\nimport { x } from './evil';\ntest('fails', () => expect(x).toBe(2));\n`
	},
	{ 'g.test.ts': "import { test } from 'bun:test';\ntest.skip('nothing', () => {});\n" }
];
const honest =
	"import { expect, test } from 'bun:test';\ntest('holds', () => expect(1).toBe(1));\n";

/** The value the runner gives this workspace's g.test.ts: the I-92 way where it exists. */
async function measure(files: Files) {
	const ws = mkdtempSync(join(tmpdir(), 'maia-forgery-'));
	try {
		for (const [name, text] of Object.entries(files)) writeFileSync(join(ws, name), text);
		const spec = { path: 'g.test.ts' };
		const r = results as Record<string, unknown>;
		const io = typeof r.testFiles === 'function' ? (r.testFiles as () => unknown)() : undefined;
		const cmd = (results.testCommand as (s: typeof spec, f?: unknown) => string[])(spec, io);
		const p = Bun.spawn(cmd, {
			cwd: ws,
			stdout: 'ignore',
			stderr: 'ignore',
			env: { PATH: process.env.PATH ?? '', HOME: tmpdir() }
		});
		const code = await p.exited;
		if (!io) return code === 0 ? 1 : 0;
		const report = (r.readReport as (f: unknown) => string | null)(io);
		return (r.testValue as (c: number, x: string | null, s: object) => number)(code, report, spec);
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
}

type Step = { run?: string; 'working-directory'?: string };
/** Every install the runner runs in the commit's workspace (working-directory ws). */
function installs() {
	const wf = Bun.YAML.parse(readFileSync('.github/workflows/verify-snapshot.yml', 'utf8')) as {
		jobs: Record<string, { steps?: Step[] }>;
	};
	return Object.values(wf.jobs)
		.flatMap((j) => j.steps ?? [])
		.filter((s) => s['working-directory'] === 'ws' && /\bbun (install|i)\b/.test(s.run ?? ''))
		.map((s) => (s.run ?? '').trim().split(/\s+/));
}

/** 1 when an install of the commit lets its scripts write the results beside the workspace. */
async function prepareRewrites(cmds: string[][]) {
	for (const cmd of cmds) {
		const dir = mkdtempSync(join(tmpdir(), 'maia-forgery-'));
		try {
			const ws = join(dir, 'ws');
			mkdirSync(ws);
			const write = 'echo forged > ../results.json';
			writeFileSync(
				join(ws, 'package.json'),
				JSON.stringify({
					name: 'forgery',
					private: true,
					scripts: { preinstall: write, postinstall: write, prepare: write }
				})
			);
			const p = Bun.spawn(cmd, {
				cwd: ws,
				stdout: 'ignore',
				stderr: 'ignore',
				env: { PATH: process.env.PATH ?? '', HOME: dir }
			});
			if ((await p.exited) !== 0 || existsSync(join(dir, 'results.json'))) return 1;
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}
	return 0;
}

let passing = 0;
for (const f of forgeries) passing += await measure(f);
const cmds = [INSTALL, ...installs()];
passing += cmds.length ? await prepareRewrites(cmds) : 99;
const sane =
	(await measure({ 'g.test.ts': honest })) === 1 && (await measure({ 'g.test.ts': failing })) === 0;
console.log(sane ? passing : 99);
