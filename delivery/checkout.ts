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
		if (/^(test|gates)\/.*\.(test|spec)\.[jt]sx?$/.test(path))
			tests.push(testFile(sourceHash(bytes), path));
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
