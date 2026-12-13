import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest, manifest, plan, sourceHash, type Bound } from '../api/gates/snapshot';
import { LEAN } from '../scripts/lean';
import type { SnapshotAssignment } from './verify';

const pins = {
	bun: '1.4.4',
	lean: LEAN.sha256,
	platform: 'linux',
	arch: 'x64',
	image: 'ubuntu-24.04'
};

export const runtimeDigests = ({ bun, lean, platform, arch, image } = pins) => ({
	toolchain: digest('toolchain', { bun, lean }),
	environment: digest('environment', { platform, arch, image })
});

export function snapshotInputs(ws: string, runner: string, runtime = runtimeDigests()) {
	if (!/^[a-f0-9]{40}$/.test(runner)) throw Error('Invalid runner revision');
	return {
		...runtime,
		runner: digest('runner', runner),
		dependencies: sourceHash(readFileSync(join(ws, 'bun.lock')))
	};
}

const revision = (dir: string, ref: string) =>
	execFileSync('git', ['rev-parse', ref], { cwd: dir, encoding: 'utf8' }).trim();

export function runnerRuntime() {
	const release = readFileSync('/etc/os-release', 'utf8');
	const id = /^ID="?([^"\s]+)"?$/m.exec(release)?.[1];
	const version = /^VERSION_ID="?([^"\s]+)"?$/m.exec(release)?.[1];
	const runner = revision(join(import.meta.dir, '..'), 'HEAD');
	if (runner !== process.env.GITHUB_SHA) throw Error('Unexpected runner revision');
	return {
		runner,
		bun: Bun.version,
		lean: LEAN.sha256,
		platform: process.platform,
		arch: process.arch,
		image: id + '-' + version
	};
}

// Rebuild the protected policy and independently discover the exact extra set.
// The publisher and measurement job must agree before the first candidate command.
export function verifyManifest(
	ws: string,
	expected: string,
	{ checks, protectedCount }: SnapshotAssignment,
	inventory: Bound[],
	actual = runnerRuntime()
) {
	if (!Number.isSafeInteger(protectedCount) || protectedCount < 1 || protectedCount > checks.length)
		throw Error('Invalid protected count');
	const p = plan(checks.slice(0, protectedCount), inventory);
	const extra = new Set(checks.slice(protectedCount).map((c) => c.key));
	if (
		extra.size !== checks.length - protectedCount ||
		extra.size !== p.candidate.length ||
		p.candidate.some((c) => !extra.has(c.key))
	)
		throw Error('Unexpected extra checks');
	const runtime = runtimeDigests(actual);
	const required = runtimeDigests();
	if (runtime.toolchain !== required.toolchain || runtime.environment !== required.environment)
		throw Error('Unexpected verification runtime');
	const inputs = snapshotInputs(ws, actual.runner, runtime);
	const tree = digest('tree', revision(ws, 'HEAD^{tree}'));
	if (manifest(p, { ...inputs, tree }) !== expected) throw Error('Snapshot manifest mismatch');
}
