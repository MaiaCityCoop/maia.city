import { execFileSync } from 'node:child_process';
import {
	lstatSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { checkRehearsal } from '../runner/delivery/rehearse-linux';

// The trusted runner creates exactly one private cache per measurement in /tmp.
// This hosted job is dedicated and sequential. Never sweep a shared prefix.
function caches() {
	return readdirSync('/tmp')
		.filter((name) => /^maia-lean-[A-Za-z0-9_-]+$/.test(name))
		.map((name) => join('/tmp', name));
}

export async function measure(
	root: string,
	p: any,
	id: string,
	candidate: string,
	fingerprint: string,
	sha: string,
	remote: string
): Promise<{ archive: string; readings: any }> {
	const { HOME, PATH, ACTIONS_ID_TOKEN_REQUEST_TOKEN, ACTIONS_ID_TOKEN_REQUEST_URL } = process.env;
	if (ACTIONS_ID_TOKEN_REQUEST_TOKEN || ACTIONS_ID_TOKEN_REQUEST_URL || !HOME || !PATH)
		throw Error('Clean rehearsal environment required');
	if (
		!isAbsolute(root) ||
		!isAbsolute(remote) ||
		![sha, candidate].every((x) => /^[a-f0-9]{40}$/.test(x)) ||
		!/^[a-f0-9]{64}$/.test(fingerprint) ||
		!/^[1-9][0-9]*$/.test(id)
	)
		throw Error('Invalid measurement inputs');
	const runner = realpathSync(join(root, 'runner'));
	const bare = realpathSync(remote);
	const home = realpathSync(HOME);
	if (home === '/' || runner !== realpathSync(join(import.meta.dir, '../runner')))
		throw Error('Unexpected rehearsal layout');
	const env = { PATH, HOME: home };
	const git = (...args: string[]) =>
		execFileSync('git', args, {
			env: { ...env, GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0' },
			encoding: 'utf8'
		}).trim();
	if (
		git('-C', runner, 'rev-parse', 'HEAD') !== sha ||
		git('-C', bare, 'rev-parse', '--is-bare-repository') !== 'true'
	)
		throw Error('Unpinned runner or invalid mirror');
	// The sandbox hides HOME before binding the isolated view of ws back into place.
	const before = new Set(caches());
	const cwd = mkdtempSync(join(home, 'cap-measure-'));
	try {
		symlinkSync(runner, join(cwd, 'runner'), 'dir');
		const ws = join(cwd, 'ws');
		git('clone', '-q', '--local', '--no-hardlinks', '--no-checkout', '--', bare, ws);
		git('-C', ws, 'checkout', '-q', '--detach', candidate);
		writeFileSync(
			join(cwd, 'checks.json'),
			JSON.stringify({
				checks: [...p.protected, ...p.candidate],
				protectedCount: p.protected.length
			}),
			{ flag: 'wx' }
		);
		execFileSync(process.execPath, ['--no-env-file', 'runner/delivery/runner.ts', 'measure'], {
			cwd,
			stdio: 'inherit',
			env: {
				...env,
				MAIA_GATE_SANDBOX: '1',
				GITHUB_SHA: sha,
				CANDIDATE: candidate,
				SNAPSHOT: id,
				MANIFEST: fingerprint
			}
		});
		const readings = JSON.parse(readFileSync(join(cwd, 'evidence/readings.json'), 'utf8'));
		const { bundle: archive } = checkRehearsal(
			p,
			candidate,
			fingerprint,
			join(cwd, 'evidence/release.tar'),
			readings
		);
		return { archive, readings };
	} finally {
		rmSync(cwd, { recursive: true, force: true });
		const fresh = caches().filter((path) => !before.has(path));
		if (fresh.length === 1) {
			const info = lstatSync(fresh[0]);
			if (info.isDirectory() && info.uid === process.getuid?.())
				rmSync(fresh[0], { recursive: true, force: true });
		}
	}
}
