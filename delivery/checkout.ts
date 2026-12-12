// Verify the checkout before trusting scanner results. Paths specify the inputs
// scanners need. They never select which checks run or authorize result reuse.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gitBlobId } from '../api/gates/git-oid';
import { sourceHash, type Bound } from '../api/gates/snapshot';
import { testFile, verifySources } from './verify';

// Empty roots and unrelated placeholders must not turn a missing scanner scope into a zero.
// Only require real inputs. The retired mods tree remains optional and static hosts assets.
const scopes = [
	'api/ops/**/*.ts',
	'api/routes/**/*.ts',
	'api/shared/**/*.ts',
	'src/**/*.ts',
	'src/**/*.svelte',
	'scripts/**/*.ts',
	'delivery/**/*.ts',
	'gates/**/*.ts',
	'db/**/*.sql',
	'test/**/*.ts',
	'static/**/*',
	'e2e/**/*.ts',
	'.github/actions/**/*.{yml,yaml}',
	'.github/workflows/*.{yml,yaml}',
	'api/tsconfig.json',
	'scripts/tsconfig.json',
	'neon.ts',
	'package.json',
	'bun.lock',
	'vite.config.ts',
	'playwright.config.ts'
];

export function requireScannerInputs(paths: string[]) {
	const visible = paths.filter(
		(p) => !/(?:^|\/)(?:node_modules|\.[^/]+)(?:\/|$)/.test(p.replace(/^\.github\//, ''))
	);
	for (const scope of scopes) {
		const glob = new Bun.Glob(scope);
		if (
			!visible.some(
				(p) => glob.match(p) && !(scope.startsWith('api/') && /\.(?:test|d)\.ts$/.test(p))
			)
		)
			throw Error('Missing scanner input ' + scope);
	}
}

// Bun discovers dot and underscore suites everywhere in the tree. The required
// browser job owns only actual Playwright suites under its configured testDir.
// Never rely on a comment, a type import or a directory name to opt a test out.
export function suite(path: string, bytes: Uint8Array) {
	if (!/[._](test|spec)\.(?:[cm]?[jt]s|[jt]sx)$/.test(path)) return null;
	if (/^e2e\/.*\.(test|spec)\./.test(path)) {
		const loader = path.endsWith('tsx') ? 'tsx' : path.endsWith('ts') ? 'ts' : 'jsx';
		const { imports } = new Bun.Transpiler({ loader }).scan(bytes);
		if (imports.some((i) => i.kind === 'import-statement' && i.path === '@playwright/test')) {
			if (imports.some((i) => i.path === 'bun:test')) throw Error('Mixed test runners ' + path);
			return 'playwright';
		}
	}
	return 'bun';
}

export function checkout(
	ws: string,
	candidate: string,
	assigned?: Bound[],
	protectedChecks?: Bound[]
) {
	const root = realpathSync(ws);
	const git = (...args: string[]) =>
		execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	if (!/^[a-f0-9]{40}$/.test(candidate) || git('rev-parse', 'HEAD').trim() !== candidate)
		throw Error('Wrong checkout');
	if (git('write-tree').trim() !== git('rev-parse', 'HEAD^{tree}').trim())
		throw Error('Index mismatch');
	const entries = git('ls-tree', '-rz', 'HEAD').split('\0').filter(Boolean);
	const paths: string[] = [];
	const tests: Bound[] = [];
	for (const entry of entries) {
		const tab = entry.indexOf('\t');
		const [mode, kind, oid] = entry.slice(0, tab).split(' ');
		const path = entry.slice(tab + 1);
		const file = join(root, path);
		if (
			kind !== 'blob' ||
			!['100644', '100755'].includes(mode) ||
			realpathSync(file) !== file ||
			!statSync(file).isFile()
		)
			throw Error('Unsafe input ' + path);
		const bytes = readFileSync(file);
		if (gitBlobId(bytes) !== oid) throw Error('Changed input ' + path);
		paths.push(path);
		if (suite(path, bytes) === 'bun') tests.push(testFile(sourceHash(bytes), path));
	}
	requireScannerInputs(paths);
	if (!tests.length) throw Error('Empty test inventory');
	// A valid hash on disk alone is insufficient. Every assigned source belongs to the pinned tree.
	if (assigned || protectedChecks) {
		const checks = [...(assigned ?? []), ...(protectedChecks ?? [])];
		const tracked = new Set(paths);
		for (const { path } of checks) if (!tracked.has(path)) throw Error('Untracked source ' + path);
		verifySources(root, { checks });
	}
	if (assigned) {
		const keys = new Set(assigned.map((g) => g.key));
		for (const test of tests) if (!keys.has(test.key)) throw Error('Unassigned test ' + test.path);
	}
	return tests;
}
