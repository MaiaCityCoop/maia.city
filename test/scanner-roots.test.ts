// I-395. Real scanners on a tracked tree. Exercise sibling roots together so a
// valid result elsewhere cannot mask a directory silently dropped from a scan.
import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { measure } from './helpers/measure';
import { scannerTree } from './helpers/scanner-tree';

test('a genuine zero, a violation in every source scope and unavailable inputs stay distinct', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-scanner-scope-'));
	const put = (path: string, data: string) => {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), data);
	};
	const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
	const scan = (name: string) => measure(name, dir);
	try {
		git('init', '-q');
		for (const path of scannerTree) put(path, '{}');
		const sources = scannerTree.filter((p) =>
			/^(api|scripts|src|gates|test|db|e2e)\/.*\.(svelte|ts|sql)$/.test(p)
		);
		const optional = 'mods/optional.ts';
		git('add', '-f', '.');
		expect(scan('suppressions').count).toBe(0);
		// A local, untracked source never counts. Optional roots count once tracked.
		const violation = 'test.' + "only('intentional violation',()=>{})";
		put(optional, violation);
		expect(scan('suppressions').count).toBe(0);
		git('add', '-f', optional);
		for (const p of sources) put(p, violation);
		const findings = scan('suppressions');
		expect(findings.count).toBe(sources.length + 1);
		for (const p of [...sources, optional]) expect(findings.log).toContain(p + ':1');
		expect(scan('unsafe-html').count).toBe(0);
		for (const p of ['static/fixture.html', 'src/fixture.svelte'])
			put(p, 'el.inner' + 'HTML = value');
		expect(scan('unsafe-html').count).toBe(2);
		expect(scan('no-runtime-installs').count).toBe(0);
		put('.github/actions/setup/action.yml', 'runs:\n  steps:\n    - run: apt install example');
		put(
			'.github/workflows/test.yml',
			'jobs:\n  build:\n    steps:\n      - run: apt install example'
		);
		expect(scan('no-runtime-installs').count).toBe(2);
		expect(scan('runtime-deps').count).toBe(0);
		put('package.json', JSON.stringify({ dependencies: { example: '1' } }));
		expect(scan('runtime-deps').count).toBe(1);
		expect(scan('pipeline-second-paths').count).toBe(0);
		put('neon.ts', "[{cron:'a'},{cron:'b'}]");
		expect(scan('pipeline-second-paths').count).toBe(1);
		const before = scan('dead-code');
		expect(before.log).toContain('delivery/fixture.ts');
		put('vite.config.ts', "import 'delivery/fixture';");
		expect(scan('dead-code').count).toBeLessThan(before.count);
		put('vite.config.ts', '{}');
		put('playwright.config.ts', "import 'delivery/fixture';");
		expect(scan('dead-code').log).not.toContain('delivery/fixture.ts');
		git('rm', '-q', '-f', '.github/actions/setup/action.yml');
		expect(() => scan('no-runtime-installs')).toThrow('No scanner inputs under .github/actions');
		rmSync(join(dir, 'db/fixture.sql'));
		expect(() => scan('suppressions')).toThrow('db/fixture.sql');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
