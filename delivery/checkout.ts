// Verify the checkout before trusting scanner results. Paths specify the inputs
// scanners need. They never select which checks run or authorize result reuse.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gitBlobId } from '../api/gates/git-oid';
import { sourceHash, type Bound } from '../api/gates/snapshot';
import { testFile } from './verify';

export const scannerInputs = [
	'api/ops/',
	'api/routes/',
	'api/shared/',
	'src/',
	'scripts/',
	'gates/',
	'db/',
	'test/',
	'static/',
	'e2e/',
	'.github/actions/',
	'.github/workflows/',
	'package.json',
	'bun.lock',
	'vite.config.ts',
	'playwright.config.ts'
];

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

export function checkout(ws: string, candidate: string, assigned?: Bound[]) {
	const root = realpathSync(ws);
	const git = (...args: string[]) =>
		execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	if (!/^[a-f0-9]{40}$/.test(candidate) || git('rev-parse', 'HEAD').trim() !== candidate)
		throw Error('Wrong checkout');
	if (git('write-tree').trim() !== git('rev-parse', 'HEAD^{tree}').trim())
		throw Error('Index mismatch');
	const entries = git('ls-tree', '-rz', 'HEAD').split('\0').filter(Boolean);
	const paths = new Set<string>();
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
		paths.add(path);
		if (suite(path, bytes) === 'bun') tests.push(testFile(sourceHash(bytes), path));
	}
	for (const input of scannerInputs) {
		const present = input.endsWith('/')
			? [...paths].some((p) => p.startsWith(input))
			: paths.has(input);
		if (!present) throw Error('Missing scanner input ' + input);
	}
	if (!tests.length) throw Error('Empty test inventory');
	if (assigned) {
		const keys = new Set(assigned.map((g) => g.key));
		for (const test of tests) if (!keys.has(test.key)) throw Error('Unassigned test ' + test.path);
	}
	return tests;
}
