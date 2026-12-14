// Runs in a disposable bare checkout. Input is the ordered snapshot assigned by Live.
// Exclude absent heads before merging. Transport and inventory failures still abort the lease.
import { execFileSync, spawnSync } from 'node:child_process';
import type { Pool } from 'pg';
import { digest, manifest, type Plan } from '../api/gates/snapshot';
import { register } from '../api/ops/snapshot';

type Member = { id: string; head: string };
// A branch can advance or disappear between admission and the publisher's fetch.
// Resolve exact object IDs together. Never substitute the current branch tip.
function availability(dir: string, base: string, changes: Member[]) {
	const ids = [base, ...changes.map((c) => c.head)];
	if (ids.some((id) => !/^[0-9a-f]{40}$/.test(id))) throw Error('Invalid revision');
	const rows = execFileSync(
		'git',
		['--no-replace-objects', 'cat-file', '--batch-check=%(objectname) %(objecttype)'],
		{
			cwd: dir,
			input: ids.join('\n') + '\n',
			encoding: 'utf8'
		}
	)
		.trim()
		.split('\n');
	if (rows.length !== ids.length || rows[0] !== base + ' commit')
		throw Error('Invalid composition base');
	return new Map(
		ids.map((id, i) => {
			const [oid, kind] = rows[i].split(' ');
			if (oid !== id || !['commit', 'missing', 'blob', 'tree', 'tag'].includes(kind))
				throw Error('Invalid object inventory');
			return [id, kind];
		})
	);
}

function merge(dir: string, tip: string, head: string) {
	const args = ['--no-replace-objects', 'merge-tree', '--write-tree', '--no-messages', tip, head];
	const r = spawnSync('git', args, {
		cwd: dir,
		encoding: 'utf8',
		timeout: 90000,
		maxBuffer: 64 * 1024 * 1024
	});
	if (!r.error && r.status === 0 && /^[a-f0-9]{40}\n$/.test(r.stdout)) return r.stdout.trim();
	if (!r.error && r.status === 1 && /^[a-f0-9]{40}\n/.test(r.stdout)) return null;
	// Unrelated histories have no merge base. Other Git failures are not conflicts.
	if (
		!r.error &&
		r.status === 128 &&
		spawnSync('git', ['--no-replace-objects', 'merge-base', tip, head], {
			cwd: dir,
			timeout: 90000
		}).status === 1
	)
		return null;
	throw Error('Cannot compute merge tree');
}

export function compose(
	dir: string,
	base: string,
	changes: Member[],
	accept: (tree: string) => boolean
) {
	const git = (...args: string[]) =>
		execFileSync('git', ['--no-replace-objects', ...args], {
			cwd: dir,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe']
		}).trim();
	const objects = availability(dir, base, changes);
	const unavailable: string[] = [];
	const conflicts: string[] = [];
	let tip = base;
	for (const { id, head } of changes) {
		const kind = objects.get(head);
		const tree = kind === 'commit' ? merge(dir, tip, head) : null;
		if (!tree || !accept(tree)) {
			if (kind === 'missing') unavailable.push(id);
			conflicts.push(id);
			continue;
		}
		tip = git('commit-tree', tree, '-p', tip, '-p', head, '-m', 'Integrate change ' + id);
	}
	return {
		tip: tip === base ? null : tip,
		conflicts,
		unavailable,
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
		policy: string,
		role?: 'base'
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
		const baseline = await inspect(job.base, job.policy, 'base');
		if (baseline.plan.policy !== job.policy) throw Error('Snapshot policy mismatch');
		const { tip, conflicts, unavailable, tree } = compose(dir, job.base, changes, baseline.accept);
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
		await db.query('select delivery.compose($1,$2,$3,$4,$5,$6)', [
			job.id,
			conflicts,
			tip,
			fingerprint,
			tests,
			unavailable
		]);
		return { id: job.id, members: job.members, tip, conflicts, unavailable };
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
