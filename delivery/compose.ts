// Runs in a disposable bare checkout. Input is the ordered snapshot assigned by Live.
// A merge conflict is local. Missing history and Git errors invalidate the whole attempt.
import { execFileSync } from 'node:child_process';
import type { Pool } from 'pg';
import { digest, manifest, type Plan } from '../api/gates/snapshot';
import { register } from '../api/ops/snapshot';

type Member = { id: string; head: string };
export function compose(
	dir: string,
	base: string,
	changes: Member[],
	accept: (tree: string) => boolean
) {
	const git = (...args: string[]) =>
		execFileSync('git', args, {
			cwd: dir,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe']
		}).trim();
	const conflicts: string[] = [];
	let tip = base;
	for (const { id, head } of changes) {
		if (![tip, head].every((x) => /^[0-9a-f]{40}$/.test(x))) throw Error('invalid revision');
		let tree: string;
		try {
			tree = git('merge-tree', '--write-tree', '--no-messages', tip, head);
		} catch (e) {
			if ((e as { status: number }).status !== 1) throw e;
			conflicts.push(id);
			continue;
		}
		if (!accept(tree)) {
			conflicts.push(id);
			continue;
		}
		tip = git('commit-tree', tree, '-p', tip, '-p', head, '-m', 'Integrate change ' + id);
	}
	return {
		tip: tip === base ? null : tip,
		conflicts,
		tree: digest('tree', git('rev-parse', tip + '^{tree}'))
	};
}

type Lease = { id: string; base: string; policy: string; members: string[] };
type Inputs = Omit<Parameters<typeof manifest>[1], 'tree'>;

// Live owns the lease. Neither Git nor storage runs inside a DB transaction.
// Publish only to an immutable snapshot ref and read its actual SHA back.
// A late publication can leave an orphan ref but never authorizes verification.
export async function composeNext(
	db: Pool,
	dir: string,
	inspect: (
		tip: string,
		policy: string
	) => Promise<{ plan: Plan; inputs: Inputs; accept: (tree: string) => boolean }>,
	publish: (snapshot: string, tip: string) => Promise<string>,
	hint?: { snapshot: string; suspect: string }
) {
	const {
		rows: [job]
	} = await db.query<Lease>(
		'select id,base,policy,members from delivery.take($1,$2) where id is not null',
		[hint?.snapshot ?? null, hint?.suspect ?? null]
	);
	if (!job) return null;
	try {
		const { rows: changes } = await db.query<Member>(
			"select id,head from delivery.change where id=any($1::bigint[]) and state='checking' order by array_position($1,id)",
			[job.members]
		);
		if (!changes.length || changes.length !== job.members.length)
			throw Error('Incomplete snapshot');
		const baseline = await inspect(job.base, job.policy);
		if (baseline.plan.policy !== job.policy) throw Error('Snapshot policy mismatch');
		const { tip, conflicts, tree } = compose(dir, job.base, changes, baseline.accept);
		let fingerprint: string | null = null;
		let tests: string[] = [];
		if (tip) {
			const { plan, inputs } = await inspect(tip, job.policy);
			if (plan.policy !== job.policy) throw Error('Snapshot policy mismatch');
			fingerprint = manifest(plan, { ...inputs, tree });
			await register(db, plan);
			tests = plan.candidate.map((g) => g.key);
			if ((await publish(job.id, tip)) !== tip) throw Error('Snapshot publication mismatch');
		}
		await db.query('select delivery.compose($1,$2,$3,$4,$5)', [
			job.id,
			conflicts,
			tip,
			fingerprint,
			tests
		]);
		return { id: job.id, members: job.members, tip, conflicts };
	} catch (error) {
		// Only relinquish this unpublished lease. A lost acknowledgement after a
		// successful compose must never invalidate work already sent for verification.
		await db.query(
			`update delivery.snapshot set deadline=least(deadline,clock_timestamp())
 where id=$1 and state='active' and candidate is null
 and exists(select from delivery.stream where active=$1)`,
			[job.id]
		);
		throw error;
	}
}
