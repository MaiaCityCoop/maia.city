// I-330 (slice 1 of I-311): a measure in gates/arch lists and reads the repository through
// gates/arch/lib.ts, not with its own walk. Pins:
//   - the measures this slice moved import lib.ts and list no files themselves (no readdirSync,
//     ls-files or new Glob), so the next copy of a walk is a red gate, not a review comment;
//   - lib.ts lists what git tracks (an untracked file is not measured), leaves out a name below a
//     root that starts with a dot or is node_modules, as the walks did, and walks a tree outside
//     git (where a measure's own test plants its files);
//   - report() prints each finding on stderr and the count on stdout;
//   - G-352's measure (gates/arch/test-setup-copies.ts, committed here byte for byte) counts what
//     it names.
import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const LIB = join(ROOT, 'gates/arch/lib.ts');

const MOVED = [
	'access-outside-caps',
	'boundaries',
	'chrome-outside-shell',
	'dead-code',
	'dynamic-code',
	'egress-outside-gateway',
	'env-outside-config',
	'frontend-files',
	'import-cycles',
	'job-timeout-max',
	'llm-outside-gateway',
	'long-files',
	'long-functions',
	'model-names',
	'module-names',
	'neon-contract-gaps',
	'no-runtime-installs',
	'queries-in-loops',
	'route-logic',
	'sdk-outside-seams',
	'secrets-in-code',
	'secrets-outside-gateway'
];

test.each(MOVED)('gates/arch/%s.ts lists files through lib.ts', (name) => {
	const src = readFileSync(join(ROOT, 'gates/arch', `${name}.ts`), 'utf8');
	expect(src).toContain("from './lib'");
	expect(src).not.toMatch(/readdirSync|ls-files|new Glob/);
});

/** Runs a script that imports lib.ts in dir and answers what it printed. */
const run = (dir: string, script: string) => {
	const file = join(dir, 'probe.ts');
	writeFileSync(file, `import * as lib from ${JSON.stringify(LIB)};\n${script}`);
	const r = Bun.spawnSync(['bun', file], { cwd: dir });
	rmSync(file);
	return { out: r.stdout.toString(), err: r.stderr.toString() };
};
const tree = (files: Record<string, string>) => {
	const dir = mkdtempSync(join(tmpdir(), 'i330-'));
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	return dir;
};
const git = (dir: string, ...args: string[]) => Bun.spawnSync(['git', ...args], { cwd: dir });
const PLANTED = {
	'api/a.ts': 'a',
	'api/.hidden/b.ts': 'b',
	'api/node_modules/c.ts': 'c',
	'api/untracked.ts': 'd',
	'.github/workflows/ci.yml': 'e'
};
const LIST = "console.log(JSON.stringify(lib.files('api', '.github')));";

test('lib.ts lists the files git tracks, below each root without dot names or node_modules', () => {
	const dir = tree(PLANTED);
	try {
		git(dir, 'init', '-q');
		git(dir, 'add', '-f', 'api/a.ts', 'api/.hidden/b.ts', 'api/node_modules/c.ts', '.github');
		expect(JSON.parse(run(dir, LIST).out).sort()).toEqual(['.github/workflows/ci.yml', 'api/a.ts']);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('lib.ts walks a tree outside git the same way', () => {
	const dir = tree(PLANTED);
	try {
		expect(JSON.parse(run(dir, LIST).out).sort()).toEqual([
			'.github/workflows/ci.yml',
			'api/a.ts',
			'api/untracked.ts'
		]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('lib.ts blanks comments keeping lines, finds a line by offset and reports a count', () => {
	const dir = tree({});
	try {
		const r = run(
			dir,
			[
				"const src = 'a // x\\n/* y\\n z */ b\\nc';",
				'console.error(JSON.stringify(lib.code(src)));',
				"console.error(lib.lineOf(src)(src.indexOf('c')));",
				"lib.report(['one', 'two']);"
			].join('\n')
		);
		expect(r.out).toBe('2\n');
		expect(r.err).toBe('"a \\n    \\n      b\\nc"\n4\none\ntwo\n');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('gates/arch/test-setup-copies.ts counts each setup copy once, not lib.ts or test/helpers', () => {
	const dir = tree({
		'test/a.test.ts': 'await startLocal();',
		'test/helpers/local.ts': 'await startLocal();',
		'gates/arch/walks.ts': "readdirSync('api');",
		'gates/arch/lib.ts': "readdirSync('.');",
		'test/golden/surface/ops.json': '{}',
		'test/b.test.ts': `const ci = { ${'event'}: 'push' };`
	});
	try {
		git(dir, 'init', '-q');
		git(dir, 'add', '.');
		const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch/test-setup-copies.ts')], { cwd: dir });
		expect(r.stdout.toString()).toBe('4\n');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('scanner distinguishes absent inputs from a measured zero', () => {
	const dir = tree({ 'api/a.ts': '', 'bun.lock': '{}' });
	try {
		const probe = "lib.report(lib.files('api').filter(f=>lib.text(f).length>0));";
		expect(run(dir, probe).err).toContain('Missing Git metadata');
		git(dir, 'init', '-q');
		expect(run(dir, probe).err).toContain('Empty Git index');
		git(dir, 'add', 'api/a.ts', 'bun.lock');
		expect(run(dir, probe)).toEqual({ out: '0\n', err: '' });
		expect(run(dir, "lib.files('absent');")).toMatchObject({
			out: '',
			err: expect.stringContaining('No scanner inputs')
		});
		expect(run(dir, "lib.text('absent');").err).toContain('ENOENT');
		rmSync(join(dir, 'api/a.ts'));
		expect(run(dir, probe).err).toContain('ENOENT');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
