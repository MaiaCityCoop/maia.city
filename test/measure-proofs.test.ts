// I-186: mutation testing of the gates. Each measure that had no proof gets one here: on a
// throwaway tree it counts the violation it names, and not the allowed form beside it. The last
// test holds every measure in gates/arch to this (unproved-measures, == 0).
import { describe, expect, test } from 'bun:test';
import { unlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { measure, on, scannerCount } from './helpers/measure';
const ROOT = resolve(import.meta.dir, '..');

const git = (dir: string, ...args: string[]) => Bun.spawnSync(['git', ...args], { cwd: dir });
const lines = (n: number) =>
	Array.from({ length: n }, (_, i) => `export const x${i} = ${i};`).join('\n') + '\n';

describe('CI workflows', () => {
	const wf = (jobs: string) => ({ '.github/workflows/ci.yml': `on: push\njobs:\n${jobs}` });
	test('a reusable caller inherits its timeout, an ordinary job must declare one', () => {
		const caller = '  reuse:\n    uses: ./.github/workflows/other.yml\n';
		const valid = '  build:\n    runs-on: x\n    timeout-minutes: 5\n';
		expect(on(wf(caller + valid), 'job-timeout-max').count).toBe(5);
		const r = on(wf(caller + valid + '  missing:\n    runs-on: x\n'), 'job-timeout-max');
		expect(r.count).toBeGreaterThan(30);
		expect(r.log).toContain('job missing');
	});
	test.each(['0', '-1', '1.5', 'null', 'true', 'invalid'])(
		'invalid timeout %s fails the same bound as an unbounded job',
		(value) => {
			const r = on(wf(`  bad:\n    timeout-minutes: ${value}\n`), 'job-timeout-max');
			expect(r.count).toBeGreaterThan(30);
			expect(r.log).toContain('job bad');
		}
	);
	test('job-timeout-max prints the largest timeout and names a job above 30', () => {
		const r = on(
			wf('  a:\n    timeout-minutes: 12\n  b:\n    timeout-minutes: 45\n'),
			'job-timeout-max'
		);
		expect(r.count).toBe(45);
		expect(r.log).toContain('job b allows 45 minutes');
	});
	test('no-runtime-installs counts apt and --with-deps steps, in workflows and actions', () => {
		const r = on(
			{
				...wf(
					'  a:\n    steps:\n      - run: sudo apt-get install -y graphviz\n      - run: bunx playwright install chromium\n'
				),
				'.github/actions/setup/action.yml':
					'runs:\n  using: composite\n  steps:\n    - run: bunx playwright install --with-deps\n      shell: bash\n'
			},
			'no-runtime-installs'
		);
		expect(r.count).toBe(2);
	});
});

describe('package and files', () => {
	test('runtime-deps counts dependencies, not devDependencies', () => {
		const r = on(
			{
				'package.json': JSON.stringify({
					dependencies: { a: '1', b: '1' },
					devDependencies: { c: '1' }
				})
			},
			'runtime-deps'
		);
		expect(r.count).toBe(2);
	});
	test('size-limits counts a source file over 400 lines, not one at 400 or a non-source file', () => {
		const r = on(
			{
				'api/long.ts': lines(401),
				'src/long.svelte': Array(401).fill('text').join('\n'),
				'delivery/deploy.ts': lines(401),
				'api/edge.ts': lines(400),
				'src/notes.md': lines(900),
				'scripts/.keep': '',
				'e2e/.keep': '',
				'mods/.keep': ''
			},
			'size-limits'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('src/long.svelte: 401 lines');
		expect(r.log).toContain('delivery/deploy.ts: 401 lines');
		expect(r.log).toContain('api/long.ts: 401 lines');
	});
});

describe('the model gateway (I-182)', () => {
	test('llm-outside-gateway counts client calls and endpoints outside api/ai.ts, not comments', () => {
		const r = on(
			{
				'api/ai.ts':
					"await client.chat.completions.create({}); fetch('https://x/v1/chat/completions');",
				'api/bad.ts':
					'// client.chat.completions.create is how not to do it\nawait client.embeddings.create({});\nfetch(`${base}/v1/chat/completions`);\n',
				'src/x.svelte': '<script>gateway.chat({ model })</script>'
			},
			'llm-outside-gateway'
		);
		expect(r.count).toBe(3);
		expect(r.log).not.toMatch(/^api\/ai\.ts/m);
	});
	test('model-names counts a model named in code outside api/config.ts, not in a comment', () => {
		const r = on(
			{
				'api/config.ts': "export const ai = 'qwen3-32b';",
				'scripts/run.ts': "// we tried 'llama-3' once\nconst m = 'gpt-4o-mini';\n",
				'api/ok.ts': "const label = 'a llama in a field';"
			},
			'model-names'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('scripts/run.ts:2');
	});
	test('unversioned-prompts counts a system message outside api/ai.ts', () => {
		const r = on(
			{
				'api/ai.ts': "messages.push({ role: 'system', content: p.text });",
				'mods/m.ts':
					"const msgs = [{ role: 'system', content: 'You are...' }, { role: 'user', content: q }];"
			},
			'unversioned-prompts'
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('mods/m.ts:1');
	});
});

describe('access (I-172)', () => {
	test('access-outside-caps counts a role compared and a listed op set outside api/access', () => {
		const r = on(
			{
				'api/access/index.ts': "if (user.role === 'admin') return true;",
				'api/ops/x.ts':
					"if (user.role === 'admin') throw new Error();\nconst OPS = new Set(['intent.get', 'intent.list']);\n// user.role === 'admin' in a comment\n"
			},
			'access-outside-caps'
		);
		expect(r.count).toBe(2);
	});
	test.each([
		['agent gated', 'if (user.agent !== null) limit();'],
		['agent gated', 'const ok = user.agent && mayWrite;'],
		['op names listed', "const OPS = new Set([\n\t'intent.get',\n\t'intent.list'\n]);"],
		['exposure flag', 'export const op = { mcp: false };'],
		['op input shaped', "if (call.op === 'intent.move') return call.input.state === 'archived';"],
		['op input shaped', "if ('intent.move' === call.op) return false;"],
		['op family tested', "if (op.startsWith('gate.')) return false;"]
	])('access-outside-caps finds %s: %s', (_, code) => {
		// Only api/access decides access, so the same line counts once.
		const r = on({ 'api/access/index.ts': code, 'api/ops/x.ts': code }, 'access-outside-caps');
		expect(r.count).toBe(1);
	});
});

describe('what git tracks and tsc reads', () => {
	test('source-only-gates counts a tracked gate test that only reads source, not one that runs the app or the one fixture', () => {
		const r = on(
			{
				'gates/reads.test.ts': "import { readFileSync } from 'node:fs';\nreadFileSync('api/x.ts');",
				'gates/runs.test.ts': "import { runOp } from '../api/ops';",
				'gates/fixture.test.ts': "const { run } = useLocal('x');",
				'gates/untracked.test.ts': "import { readFileSync } from 'node:fs';"
			},
			'source-only-gates',
			(dir) => {
				git(dir, 'init', '-q');
				git(dir, 'add', 'gates/reads.test.ts', 'gates/runs.test.ts', 'gates/fixture.test.ts');
			}
		);
		expect(r.count).toBe(1);
		expect(r.log).toContain('gates/reads.test.ts');
	});
	test('shared fixtures must actually start the app and be called', () => {
		const source = "import { helper } from '../test/helpers/real';";
		const r = on(
			{
				'test/helpers/real.ts': 'export function helper(x:string){return useLocal(x)}',
				'test/helpers/stub.ts': 'export function helper(x:string){return x}',
				'gates/unused.test.ts': source + " // helper('x')",
				'gates/run.test.ts': source + " helper('x')",
				'gates/stub.test.ts': source.replace('real', 'stub') + " helper('x')"
			},
			'source-only-gates'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('unused.test.ts');
		expect(r.log).toContain('stub.test.ts');
	});
	test('intent-state-copies counts state writes, lists and predicates outside the lifecycle (I-294)', () => {
		const r = on(
			{
				'api/ops/a.ts':
					"q(`UPDATE intent SET state = $2 WHERE id = $1`);\nconst L = ['merged', 'live'];\nq(`SELECT 1 FROM intent WHERE state IN ('idea', 'defined')`);\nq(`SELECT 1 FROM intent WHERE state = 'proposal'`);",
				'api/ops/b.ts':
					"q(`SELECT 1 FROM intent WHERE ${IS_OPEN('state')}`);\nconst one = ['live'];",
				'api/intent-lifecycle.ts': "export const S = ['idea', 'defined'];",
				'api/ops/brain-x.ts': "q(`SELECT 1 FROM memory WHERE state = 'live'`);",
				'src/lib/c.svelte': "const F = ['idea', 'working'];"
			},
			'intent-state-copies',
			(dir) => {
				git(dir, 'init', '-q');
				git(dir, 'add', '.');
			}
		);
		expect(r.count).toBe(5);
		expect(r.log).toContain('api/ops/a.ts: 4 copies');
		expect(r.log).toContain('src/lib/c.svelte: 1 copies');
		expect(r.log).not.toContain('b.ts');
		expect(r.log).not.toContain('intent-lifecycle');
		expect(r.log).not.toContain('brain');
	});
	const strict = JSON.stringify({ compilerOptions: { strict: true, noEmit: true, types: [] } });
	const linked = (dir: string) =>
		symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
	test('type-errors-scripts counts each tsc error in scripts', () => {
		const r = on(
			{
				'scripts/tsconfig.json': JSON.stringify({
					compilerOptions: { strict: true, noEmit: true, types: [] },
					include: ['*.ts']
				}),
				'scripts/bad.ts': "export const n: number = 'one';\nexport const s: string = 2;\n",
				'scripts/good.ts': 'export const ok = 1;\n'
			},
			'type-errors-scripts',
			linked
		);
		expect(r.count).toBe(2);
	});
	test('typescript-only counts tracked JavaScript anywhere and tsc errors in tracked test files only', () => {
		const r = on(
			{
				'api/tsconfig.json': strict,
				'test/bad.test.ts': "export const n: number = 'one';\n",
				'test/untracked.test.ts': 'export const s: string = 2;\n',
				'scripts/build.mjs': 'export const a = 1;\n',
				'prettier.config.js': 'export default {};\n',
				'scripts/untracked.cjs': 'module.exports = 1;\n',
				'scripts/fine.ts': 'export const b = 1;\n'
			},
			'typescript-only',
			(dir) => {
				linked(dir);
				git(dir, 'init', '-q');
				git(
					dir,
					'add',
					'test/bad.test.ts',
					'scripts/build.mjs',
					'prettier.config.js',
					'scripts/fine.ts'
				);
			}
		);
		expect(r.count).toBe(3);
	});
});

describe('dead code (I-208)', () => {
	test('dead-code counts an export nothing uses and a file nothing reaches (once), not route files, kept names or a script package.json runs', () => {
		const r = on(
			{
				'api/a.ts':
					'export const used = 1;\nexport const dead = 2;\n/** kept: a pinned gate imports it */\nexport const KEPT = 3;\nexport const self = 4;\nconst x = self;\n',
				'api/b.ts': "import { used } from './a';\n/** other doc */\nconst kept = used;\n",
				'api/orphan.ts': 'export const nobody = 1;\n',
				'scripts/run.ts': "import '../api/b';\n",
				'package.json': JSON.stringify({ scripts: { run: 'bun scripts/run.ts' } }),
				'src/routes/+layout.ts': 'export const prerender = true;\n'
			},
			'dead-code'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/a.ts:2 exports dead');
		expect(r.log).toContain('api/orphan.ts is reached from nowhere');
		expect(r.log).not.toContain('KEPT');
		expect(r.log).not.toContain('self');
		expect(r.log).not.toContain('+layout');
		expect(r.log).not.toContain('scripts/run.ts');
	});
});

describe('the pipeline declared once (I-318)', () => {
	test('a missing tracked workflow cannot look like zero duplicate paths', () => {
		expect(() =>
			on(
				{ 'neon.ts': 'export default {};', '.github/workflows/check.yml': 'on: push' },
				'pipeline-second-paths',
				(dir) => {
					expect(git(dir, 'init', '-q').exitCode).toBe(0);
					expect(git(dir, 'add', '.').exitCode).toBe(0);
					unlinkSync(join(dir, '.github/workflows/check.yml'));
				}
			)
		).toThrow(
			/pipeline-second-paths did not return a count:(?=.*ENOENT)(?=.*\.github\/workflows\/check\.yml)/s
		);
	});
	test('one projected actor clock is allowed; every extra job, inline workflow timer and delivery copy counts', () => {
		const scan = (overrides: Record<string, string>) =>
			on({ ...base, ...overrides }, 'pipeline-second-paths');
		const base = {
			'api/jobs.ts':
				"export const JOBS={actors:{cron:'* * * * *'},manual:{op:'job.watch'}}; // cron: ignored",
			'neon.ts': "import { JOBS } from './api/jobs';const trigger={cron:job.cron};",
			'api/forge.ts': "const repo='MaiaCityCoop/maia.city'; const check='statusCheckRollup';",
			'delivery/reader.ts': "import {review} from '../api/checks';",
			'.github/workflows/release.yaml': 'on: workflow_dispatch\n# - cron: "not a schedule"\n'
		};
		expect(scan({}).count).toBe(0);
		expect(
			scan({ 'api/jobs.ts': base['api/jobs.ts'] + "\nconst next={ 'cron': interval };" }).count
		).toBe(1);
		expect(scan({ 'neon.ts': base['neon.ts'] + " const next={cron: '0 * * * *'};" }).count).toBe(1);
		expect(
			scan({
				'.github/workflows/add.yml': "on: { schedule: [{cron: '0 * * * *'}, {cron: '0 6 * * *'}] }"
			}).count
		).toBe(2);
		expect(
			scan({
				'.github/actions/mint/action.yaml':
					"runs: {steps: [{uses: 'actions/create-github-app-token@v2'}]}"
			}).count
		).toBe(1);
		const bad = scan({
			'delivery/retry.mjs':
				"export * from '../api/checks';const repo='MaiaCityCoop/maia.city';const url='check-runs?';"
		});
		expect(bad.count).toBe(3);
		expect(bad.log).toContain('delivery/retry.mjs');
		expect(() => scan({ 'api/jobs.ts': '' })).toThrow('Missing tracked api/jobs.ts');
	});
	test('pipeline-second-paths counts mints, schedules beyond one, script re-exports, check readers beyond one and repository names beyond one', () => {
		const repo = "'MaiaCityCoop/maia.city'";
		const r = on(
			{
				'.github/workflows/a.yml':
					'on:\n  schedule:\n    - cron: "0 * * * *"\njobs:\n  a:\n    steps:\n      - uses: actions/create-github-app-token@v1\n',
				'neon.ts': "export default { a: { cron: '* * * * *' }, b: { cron: '0 * * * *' } };\n",
				'scripts/shim.ts': "export * from '../api/x';\n",
				'scripts/caller.ts': "import { x } from '../api/x';\nexport const y = x;\n",
				'api/x.ts': `export const x = ${repo};\nexport const z = 'check-runs?per_page=1';\n`,
				'scripts/one.ts': `const R = process.env.GITHUB_REPOSITORY ?? ${repo};\nconst c = 'statusCheckRollup';\n`,
				'docs/readme.ts': `const r = ${repo};\n`
			},
			'pipeline-second-paths',
			(dir) => {
				git(dir, 'init', '-q');
				git(dir, 'add', '.');
			}
		);
		// 1 mint, 1 cron + 1 Neon trigger beyond one, 1 shim, 1 reader beyond one, 1 name beyond one.
		expect(r.count).toBe(6);
		expect(r.log).toContain('scripts/shim.ts');
		expect(r.log).not.toContain('scripts/caller.ts');
		expect(r.log).toContain('1 repository names written out beyond one declaration');
	});
});

describe('every measure is proved (I-186)', () => {
	test('unproved-measures counts a tracked measure no test runs, not a helper, a proved one or an untracked one', () => {
		const r = on(
			{
				'gates/arch/indirect.ts': 'import {report} from "./helper"; report([]);',
				'test/mention.test.ts': 'spawn(["bun","gates/arch/indirect.ts"]);',
				'gates/arch/lonely.ts': 'console.log(0);',
				'gates/arch/proved.ts': 'console.log(0);',
				'gates/arch/helper.ts': 'export const report = () => console.log(0);',
				'gates/arch/wrapper.ts': "import { size } from '../../scripts/size';\nconsole.log(size());",
				'test/proved.test.ts': "expect(spawn(['bun', 'gates/arch/proved.ts']).stdout).toBe('0');",
				'test/size.test.ts': "import { size } from '../scripts/size'; expect(size()).toBe(0);"
			},
			'unproved-measures',
			(dir) => {
				writeFileSync(join(dir, 'gates/arch/live-only.ts'), 'console.log(0);');
				git(dir, 'init', '-q');
				git(dir, 'add', 'gates', 'test', ':!gates/arch/live-only.ts');
			}
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('gates/arch/indirect.ts');
		expect(r.log).toContain('gates/arch/lonely.ts');
		expect(r.log).not.toContain('live-only');
	});
	test('this repository: every measure in gates/arch is proved by a test', () => {
		const r = measure('unproved-measures');
		expect(r.log).toBe('');
		expect(r.count).toBe(0);
	});
});

test('scanner counts require a successful process and a safe unsigned integer', () => {
	const read = (out: string, exitCode = 0) =>
		scannerCount({ stdout: Buffer.from(out), stderr: Buffer.from('fixture'), exitCode });
	expect(read('0\n')).toBe(0);
	for (const output of ['', '  ', '-1', '1.2', '2\n0', '9007199254740992'])
		expect(() => read(output)).toThrow();
	expect(() => read('0', 1)).toThrow();
});
