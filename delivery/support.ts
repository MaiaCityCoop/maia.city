import { InvalidTree, suite, trackedTree } from './checkout';
import { execFileSync } from 'node:child_process';
import { LANES } from '../scripts/ci-lanes';
import { commandInputs, pinned, resolution } from '../api/gates/pinned';
import type { Bound } from '../api/gates/snapshot';

function git(root: string, ...args: string[]) {
	return execFileSync('git', ['--no-replace-objects', '-C', root, ...args], {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024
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
const resolved = (root: string, ref: string) =>
	resolution(git(root, 'show', ref + ':package.json'), (name) => commands.has(name));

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
	const paths = commandInputs(checks.map(({ path }) => path));
	for (const file of trusted.keys()) if (pinned(file)) paths.add(file);
	function matches(repo: string, tree: string, files: Map<string, string>) {
		for (const path of files.keys()) if (pinned(path) && !trusted.has(path)) return false;
		for (const path of paths) {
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
			const candidate = resolved(repo, tree);
			if (!candidate || candidate !== resolved(root, runner)) return false;
		}
		return true;
	}
	if (role === 'candidate' && !matches(ws, tip, actual))
		throw Error('Verification support mismatch');
	return (tree: string) => {
		try {
			const files = mounts(root, tree);
			for (const [path, entry] of files) {
				if (entry === actual.get(path)) continue;
				suite(path, () => git(root, 'cat-file', 'blob', entry.slice(-40)));
			}
			return (
				checks.every(({ path }) => files.get(path) === actual.get(path)) &&
				matches(root, tree, files)
			);
		} catch (error) {
			if (error instanceof InvalidTree) return false;
			throw error;
		}
	};
}
