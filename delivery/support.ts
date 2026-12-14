import { InvalidTree, suite, suiteName, trackedTree } from './checkout';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { LANES } from '../scripts/ci-lanes';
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
/** A metric that is only itself. No part of the judge travels, whatever a proposal calls it. */
const travels = ({ path, check }: Bound) =>
	check.runner === 'metric' && /^(?:gates|test)\//.test(path) && !judge.test(path);
/** Loads a module by a path that is put together at run time. */
const COMPUTED = /\b(?:import|require)\(\s*(?!['"`][^'"`$]*['"`]\s*\))/;
/**
 * Whether anything uses this check as a helper. Then a change to it would change that other one
 * unnamed. A test that runs the metric as a program is its proof, not its user.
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
	if (r.status === 1) return false;
	if (r.status !== 0) throw Error('Cannot read check imports');
	const loader = new Bun.Transpiler({ loader: 'tsx' });
	return r.stdout
		.trim()
		.split('\n')
		.map((line) => line.slice(tree.length + 1))
		.filter((file) => file !== path && /\.[cm]?[jt]sx?$/.test(file))
		.some((file) => {
			if (file.startsWith('e2e/') || !suiteName.test(file)) return true;
			const source = git(root, 'show', tree + ':' + file);
			if (COMPUTED.test(source)) return true;
			return new RegExp(named).test(
				loader
					.scanImports(source)
					.map((i) => JSON.stringify(i.path))
					.join(' ')
			);
		});
}
function mounts(root: string, ref: string) {
	if (!/^[a-f0-9]{40}$/.test(ref)) throw Error('Invalid support revision');
	return trackedTree(git(root, 'ls-tree', '-rz', ref));
}

// CI entry points, their nested scripts and the install lifecycle run candidate
// code. Read the lane names from the trusted runner, never from that candidate.
const commands = new Set(
	[
		...LANES.flat(),
		'ci:lanes',
		'model',
		'proofs',
		'test:e2e',
		'build:e2e',
		'build:fn',
		'install',
		'prepare'
	].flatMap((name) => [name, `pre${name}`, `post${name}`])
);
function resolution(root: string, ref: string) {
	const text = git(root, 'show', ref + ':package.json');
	let pkg: Record<string, unknown>;
	try {
		pkg = JSON.parse(text);
	} catch {
		return null;
	}
	if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return null;
	const scripts = pkg.scripts === undefined ? {} : pkg.scripts;
	if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) return null;
	const fields = [
		'trustedDependencies',
		'name',
		'type',
		'exports',
		'imports',
		'main',
		'module',
		'browser',
		'workspaces',
		'overrides',
		'resolutions',
		'patchedDependencies',
		'dependencies',
		'devDependencies',
		'peerDependencies',
		'optionalDependencies'
	];
	return JSON.stringify([
		fields.map((key) => [key, pkg[key] ?? null]),
		Object.entries(scripts)
			.filter(([key]) => commands.has(key))
			.sort(([a], [b]) => a.localeCompare(b))
	]);
}

const config = ['tsconfig.json', 'bunfig.toml', 'package.json'];
const extensions = [
	'',
	'.ts',
	'.tsx',
	'.js',
	'.jsx',
	'.mjs',
	'.cjs',
	'.mts',
	'.cts',
	'.json',
	'.node'
];
// Pin command resolution independently of whatever the candidate imports.
function commandInputs(checks: Bound[]) {
	const paths = new Set([
		'bun.lock',
		'.npmrc',
		'playwright.config.ts',
		'biome.jsonc',
		'api/tsconfig.json'
	]);
	for (const name of [
		'golden',
		'ci-lanes',
		'pool',
		'lean',
		'lean-access',
		'tlc',
		'check-neon-config',
		'build-fn',
		'bundle-smoke'
	]) {
		const stem = join('scripts', name);
		for (const candidate of [stem, join(stem, 'index')])
			for (const ext of extensions) paths.add(candidate + ext);
		for (const file of config) paths.add(join(stem, file));
	}
	for (const file of config) paths.add(join('scripts', file));
	for (const { path } of checks) {
		for (let dir = dirname(path); ; dir = dirname(dir)) {
			for (const name of config) paths.add(join(dir, name));
			if (dir === '.') break;
		}
	}
	return paths;
}

// G-413 builds Ladder.Access in its nearest Lake package. Protect package selection,
// compiled inputs and the proof entry points. G-388 checks regenerated AccessData.
const proofInputs =
	/^lean\/(?:.*\/)?(?:lakefile\.(?:lean|toml)|lake-manifest\.json|lean-toolchain|\.lake\/.*|.*\.[oi]lean|(?:AccessSpec|Ladder|Main|Rule)\.lean)$/;

// deploy.ts requires exact runner copies of the Neon config and entire database tree.
// Refuse additions as well as edits and removals before any member can advance Live.
// Compare the entire browser harness and non-suite test inputs by Git mode and blob.
// This also covers computed imports, fixtures and the server started by Playwright.
// Standalone Bun suites enter the measured inventory through checkout instead.
/**
 * I-467: the judge. One rule decides what belongs here: the code that itself derives, compares,
 * verifies or words what is judged, signed or shown to the signer, and the tests that hold it to
 * that. Code that only carries it (routes, the queue, configuration, the database adapter) ships
 * like any other, because those pinned tests run against it and fail when it carries wrongly.
 * The judge changes through a reviewed merge to main and the tool's own signature, never together
 * with what it judges.
 */
const judge = new RegExp(
	'^(?:' +
		[
			'delivery/',
			'\\.github/',
			'models/',
			'api/gates/',
			'api/(?:ci|review-proof|forge|audience)\\.ts$',
			'api/ops/(?:(?:snapshot|policy|release|gate)[\\w-]*|gates|admission|submission|intent-pr|delivery|passkey|deploy-review|tx|registry|run)\\.ts$',
			'src/lib/(?:Sign\\w+\\.svelte|(?:release|policy|check)-card\\.ts)$',
			'scripts/(?:gate-[\\w-]+|check-auth|live-call)\\.ts$',
			'gates/(?:test-forgery|verdict-writers)\\.ts$',
			'(?:test|gates)/(?:snapshot|policy|release|checks-travel|judge|runner|pipeline-model|promote|own-version|required-checks|sign-button|security-signer|gate-)[\\w-]*\\.test\\.ts$'
		].join('|') +
		')'
);

function pinned(path: string) {
	return (
		judge.test(path) ||
		proofInputs.test(path) ||
		path === 'neon.ts' ||
		path === 'api/jobs.ts' ||
		path.startsWith('db/') ||
		path.startsWith('e2e/') ||
		path.startsWith('test/golden/') ||
		((path.startsWith('test/') || path.startsWith('gates/')) && !suiteName.test(path)) ||
		path.split('/').includes('node_modules')
	);
}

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
	function matches(repo: string, tree: string, files: Map<string, string>, checks: Bound[]) {
		// A declared metric travels as a check of its own bytes. Every helper beside it stays pinned.
		const declared = new Set(checks.filter((c) => travels(c)).map((c) => c.path));
		const paths = commandInputs(checks);
		for (const file of trusted.keys()) if (pinned(file)) paths.add(file);
		for (const path of files.keys())
			if (pinned(path) && !trusted.has(path) && !declared.has(path)) return false;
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
				return false;
			const candidate = resolution(repo, tree);
			if (!candidate || candidate !== resolution(root, runner)) return false;
		}
		return true;
	}
	if (role === 'candidate' && !matches(ws, tip, actual, checks))
		throw Error('Verification support mismatch');
	const known = new Set(checks.map((c) => c.key));
	// Every check of the proposed set must be in the tree with exactly its declared bytes.
	const holds = (files: Map<string, string>, { key, path, check }: Bound) => {
		const entry = files.get(path);
		if (!entry) return false;
		if (known.has(key) && entry === actual.get(path)) return true;
		return sourceHash(blob(root, entry.slice(-40))) === check.source;
	};
	return (tree: string, proposed = checks) => {
		try {
			const files = mounts(root, tree);
			for (const [path, entry] of files) {
				if (entry === actual.get(path)) continue;
				suite(path, () => git(root, 'cat-file', 'blob', entry.slice(-40)));
			}
			return (
				proposed.every((c) => holds(files, c)) &&
				!proposed.some((c) => !known.has(c.key) && shared(root, tree, c)) &&
				matches(root, tree, files, proposed)
			);
		} catch (error) {
			if (error instanceof InvalidTree) return false;
			throw error;
		}
	};
}
