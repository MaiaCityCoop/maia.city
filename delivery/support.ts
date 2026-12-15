import { InvalidTree, suite, trackedTree } from './checkout';
import { execFileSync, spawnSync } from 'node:child_process';
import { commandInputs, pinned, resolution, suiteName, travelling } from '../api/gates/pinned';
import { sourceHash, type Bound } from '../api/gates/snapshot';

function git(root: string, ...args: string[]) {
	return execFileSync('git', ['--no-replace-objects', '-C', root, ...args], {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024
	});
}
const blob = (root: string, oid: string) =>
	execFileSync('git', ['--no-replace-objects', '-C', root, 'cat-file', 'blob', oid], {
		maxBuffer: 64 * 1024 * 1024
	});
const travels = ({ path, check }: Bound) => travelling(path, check.runner);
/** Loads a module by a path that is put together at run time. */
const COMPUTED = /\b(?:import|require)\(\s*(?!['"`][^'"`$]*['"`]\s*\))/;
/**
 * Whether anything uses this check as a helper. Then a change to it would change that other one
 * unnamed. A test that runs the metric as a program is its proof, not its user. I-484: says which.
 */
function shared(root: string, tree: string, { path }: Bound) {
	const stem = path.slice(path.lastIndexOf('/') + 1).replace(/\.[jt]s$/, '');
	const named = '[\'"`/]' + stem.replace(/[.]/g, '\\.') + '(\\.[jt]s)?[\'"`]';
	const r = spawnSync(
		'git',
		['--no-replace-objects', '-C', root, 'grep', '-lE', named, tree, '--'].concat([
			'gates',
			'test',
			'e2e',
			'scripts'
		]),
		{ encoding: 'utf8' }
	);
	if (r.status === 1) return null;
	if (r.status !== 0) throw Error('Cannot read check imports');
	const loader = new Bun.Transpiler({ loader: 'tsx' });
	for (const file of r.stdout
		.trim()
		.split('\n')
		.map((line) => line.slice(tree.length + 1))
		.filter((file) => file !== path && /\.[cm]?[jt]sx?$/.test(file))) {
		if (file.startsWith('e2e/') || !suiteName.test(file)) return `${file} uses ${path}`;
		const source = git(root, 'show', tree + ':' + file);
		if (COMPUTED.test(source)) return `a suite computes an import: ${file}`;
		const imports = loader.scanImports(source).map((i) => JSON.stringify(i.path));
		if (new RegExp(named).test(imports.join(' '))) return `${file} imports ${path}`;
	}
	return null;
}
function mounts(root: string, ref: string) {
	if (!/^[a-f0-9]{40}$/.test(ref)) throw Error('Invalid support revision');
	return trackedTree(git(root, 'ls-tree', '-rz', ref));
}

const resolved = (root: string, ref: string) =>
	resolution(git(root, 'show', ref + ':package.json'));

// Called after checkout verified the exact tracked tree and protected gate bytes.
// Compare mode, blob and mount against the independent runner commit. The resulting
// predicate checks each prospective merge before it can affect the batch.
// A base was verified by the tool of its time, so a newly signed tool may be ahead of it. The
// first change that lands must then bring the tool's inputs: every candidate still matches them.
export function verifySupport(
	ws: string,
	tip: string,
	checks: Bound[],
	root: string,
	runner: string,
	role: 'candidate' | 'base' = 'candidate'
) {
	if (git(ws, 'ls-files', '--others', '-z')) throw Error('Untracked verification inputs');
	const trusted = mounts(root, runner);
	const actual = mounts(ws, tip);
	/** Null when the tree runs as the signed runner does; else the file that differs (I-484). */
	function differs(repo: string, tree: string, files: Map<string, string>, checks: Bound[]) {
		// A declared metric travels as a check of its own bytes. Every helper beside it stays pinned.
		const declared = new Set(checks.filter((c) => travels(c)).map((c) => c.path));
		const paths = commandInputs(checks.map(({ path }) => path));
		for (const file of trusted.keys()) if (pinned(file)) paths.add(file);
		for (const path of files.keys())
			if (pinned(path) && !trusted.has(path) && !declared.has(path))
				return `${path} is pinned but not in the signed runner`;
		for (const path of paths) {
			if (declared.has(path)) continue;
			const expected = trusted.get(path),
				received = files.get(path);
			if (expected === received) continue;
			if (
				path !== 'package.json' ||
				!expected ||
				!received ||
				expected.split(' ')[0] !== received.split(' ')[0]
			)
				return `${path} differs from the signed runner`;
			const candidate = resolved(repo, tree);
			if (!candidate || candidate !== resolved(root, runner))
				return 'package.json resolves other dependencies than the signed runner';
		}
		return null;
	}
	if (role === 'candidate' && differs(ws, tip, actual, checks))
		throw Error('Verification support mismatch');
	const known = new Set(checks.map((c) => c.key));
	// Every check of the proposed set must be in the tree with exactly its declared bytes.
	const holds = (files: Map<string, string>, { key, path, check }: Bound) => {
		const entry = files.get(path);
		if (!entry) return false;
		if (known.has(key) && entry === actual.get(path)) return true;
		return sourceHash(blob(root, entry.slice(-40))) === check.source;
	};
	/** Null when the tree may join; else why not, naming the file (I-484). */
	return (tree: string, proposed = checks): string | null => {
		try {
			const files = mounts(root, tree);
			for (const [path, entry] of files) {
				if (entry === actual.get(path)) continue;
				suite(path, () => git(root, 'cat-file', 'blob', entry.slice(-40)));
			}
			const wrong = proposed.find((c) => !holds(files, c));
			if (wrong) return `${wrong.path} is missing or not the bytes its check declares`;
			for (const c of proposed) {
				const user = known.has(c.key) ? null : shared(root, tree, c);
				if (user) return user;
			}
			return differs(root, tree, files, proposed);
		} catch (error) {
			if (error instanceof InvalidTree) return error.message;
			throw error;
		}
	};
}
