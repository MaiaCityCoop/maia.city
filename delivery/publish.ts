import { verifySupport } from './support';
// Run only in Live's trusted Git checkout with the admitted objects already
// fetched. Origin and its credential helper belong to the host, never to a PR.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

export function gitPublisher(
	db: Pool,
	dir: string,
	runtime = runtimeDigests(),
	expectedRunner?: string,
	hint?: Parameters<typeof composeNext>[4]
) {
	const root = realpathSync(dir);
	const git = gitAt(root);
	const validate = (tip: string) => {
		if (!/^[a-f0-9]{40}$/.test(tip)) throw Error('Invalid candidate');
	};
	const inspect = async (tip: string, policy: string, role?: 'base') => {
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
		if (!current || (expectedRunner && current.runner !== expectedRunner))
			throw Error('Missing Live policy');
		const { protected: checks } = restore({ ...current, extra: [] });
		const ws = mkdtempSync(join(tmpdir(), 'maia-inventory-'));
		try {
			git('clone', '--shared', '--no-checkout', '--', root, ws);
			git('-C', ws, 'checkout', '--detach', tip);
			const inventory = checkout(ws, tip, undefined, checks);
			return {
				accept: verifySupport(ws, tip, checks, root, current.runner, role),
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
	return { inspect, publish, next: () => composeNext(db, root, inspect, publish, hint) };
}

// A conflict-only lease schedules no verification. Ask Live for another lease,
// but bound each manual dispatch even if conflicting revisions keep arriving.
export async function publishNext(next: () => ReturnType<typeof composeNext>) {
	const skipped: { id: string; conflicts: number }[] = [];
	while (skipped.length < 4) {
		const job = await next();
		if (!job) return { idle: true, skipped };
		if (job.tip) return { ...job, skipped };
		// A fresh checkout may recover a missing commit. Never burn all retries in one dispatch.
		if (job.unavailable.length) return { ...job, skipped, resume: 'publish' };
		skipped.push({ id: job.id, conflicts: job.conflicts.length });
	}
	return { skipped, limitReached: true, resume: 'publish' };
}
