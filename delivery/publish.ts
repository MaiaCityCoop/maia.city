// Run only in Live's trusted Git checkout with the admitted objects already
// fetched. Origin and its credential helper belong to the host, never to a PR.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { snapshotInputs, runtimeDigests } from './runtime';
import { plan, restore } from '../api/gates/snapshot';
import { checkout } from './checkout';
import { composeNext } from './compose';

const gitAt =
	(root: string) =>
	(...args: string[]) => {
		const result = spawnSync('git', args, {
			cwd: root,
			encoding: 'utf8',
			timeout: 90000,
			stdio: ['ignore', 'pipe', 'ignore'],
			env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
		});
		// Git's error text can contain origin's credentials.
		if (result.status !== 0) throw Error('Snapshot Git operation failed');
		return result.stdout.trim();
	};

export function gitPublisher(db: Pool, dir: string, runtime = runtimeDigests()) {
	const root = realpathSync(dir);
	const git = gitAt(root);
	const validate = (tip: string) => {
		if (!/^[a-f0-9]{40}$/.test(tip)) throw Error('Invalid candidate');
	};
	const inspect = async (tip: string, policy: string) => {
		validate(tip);
		const {
			rows: [current]
		} = await db.query(
			`select s.runner,s.policy,p.required::text[] as required,
 jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec)) as definitions
 from delivery.stream s join delivery.policy p on p.digest=s.policy
 join delivery.obligation o on o.key=any(p.required)
 where s.policy=$1 group by s.runner,s.policy,p.required`,
			[policy]
		);
		if (!current) throw Error('Missing Live policy');
		const { protected: checks } = restore({ ...current, extra: [] });
		const ws = mkdtempSync(join(tmpdir(), 'maia-inventory-'));
		try {
			git('clone', '--shared', '--no-checkout', '--', root, ws);
			git('-C', ws, 'checkout', '--detach', tip);
			const inventory = checkout(ws, tip, undefined, checks);
			return {
				plan: plan(checks, inventory),
				inputs: snapshotInputs(ws, current.runner, runtime)
			};
		} finally {
			rmSync(ws, { recursive: true, force: true });
		}
	};
	const publish = async (snapshot: string, tip: string) => {
		validate(tip);
		if (!/^[1-9][0-9]{0,18}$/.test(snapshot)) throw Error('Invalid snapshot');
		const ref = 'refs/heads/maia/snapshots/' + snapshot;
		// Empty expected value makes creation conditional on the ref being absent.
		git(
			'push',
			'--no-follow-tags',
			'--recurse-submodules=no',
			'--force-with-lease=' + ref + ':',
			'origin',
			tip + ':' + ref
		);
		const response = git('ls-remote', '--refs', '--exit-code', 'origin', ref);
		if (response !== tip + '\t' + ref) throw Error('Snapshot publication mismatch');
		return tip;
	};
	return { inspect, publish, next: () => composeNext(db, root, inspect, publish) };
}

// This entry point belongs only on a trusted host with the Live server's
// identity. Neither a GitHub runner nor the candidate supplies a DB connection.
async function once() {
	if (process.argv.length !== 3 || process.argv[2] !== 'once') throw Error('Expected once');
	const { config, readEnv, LIVE_API_URL } = await import('../api/config');
	const dir = readEnv('MAIA_PUBLISHER_CHECKOUT');
	if (
		!config.github.acceptSnapshots ||
		config.apiUrl !== LIVE_API_URL ||
		readEnv('MAIA_PUBLISHER_HOST') !== hostname() ||
		readEnv('CI') ||
		readEnv('GITHUB_ACTIONS') ||
		!dir ||
		realpathSync(dir) !== dir
	)
		throw Error('Untrusted publisher');
	const { getAdapters } = await import('../api/adapters');
	const { pool } = getAdapters().db;
	try {
		// This process serves one command. Keep database and service credentials
		// out of Git, its helpers, and any inherited Git configuration overrides.
		for (const key of Object.keys(process.env))
			if (!['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'USER'].includes(key))
				delete process.env[key];
		const git = gitAt(dir);
		const origin = 'https://github.com/' + config.github.repository + '.git';
		for (const flags of [[], ['--push']])
			if (git('remote', 'get-url', '--all', ...flags, 'origin') !== origin)
				throw Error('Unexpected origin');
		const job = await gitPublisher(pool, dir).next();
		console.log(JSON.stringify(job ?? { idle: true }));
	} finally {
		await pool.end();
	}
}

if (import.meta.main) {
	try {
		await once();
	} catch {
		// Never forward subprocess or driver diagnostics to an operator log.
		console.error(
			'Snapshot publication failed. Check host configuration, Git objects and the Live lease.'
		);
		process.exitCode = 1;
	}
}
