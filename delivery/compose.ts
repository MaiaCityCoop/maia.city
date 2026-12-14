// Runs in a disposable bare checkout. Input is the ordered snapshot assigned by Live.
// Exclude absent heads before merging. Transport and inventory failures still abort the lease.
import { execFileSync, spawnSync } from 'node:child_process';
import type { Pool } from 'pg';
import { digest, manifest, plan, type Bound } from '../api/gates/snapshot';
import type { CheckSet } from '../api/ops/policy-plan';
import type { DbContext } from '../api/ops/registry';
import { register } from '../api/ops/snapshot';
import { asked } from '../api/ops/snapshot-assignment';
import { onPool } from '../api/ops/tx';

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
	accept: (tree: string, id: string) => boolean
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
		if (!tree || !accept(tree, id)) {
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

type Change = Member & { intent: string };

/**
 * What each member alone makes of the checks at the verified tip. A change Live cannot derive, or
 * one that silently loosens what is in force, belongs to its member: null keeps that member out.
 */
async function bring(ctx: DbContext, waiting: string[], changes: Change[]) {
	const { checkChanges, policyPlan } = await import('../api/ops/policy-plan');
	const { OpError } = await import('../api/ops/registry');
	const sets = new Map<string, CheckSet | null>();
	for (const { id, intent } of changes) {
		const intents = [...waiting, intent];
		try {
			const next = await policyPlan(ctx, intents);
			const named = await checkChanges(ctx, next, intents);
			sets.set(id, named.some((c) => c.brings.includes(intent) && c.looser) ? null : next);
		} catch (error) {
			if (!(error instanceof OpError)) throw error;
			sets.set(id, null);
		}
	}
	return sets;
}

/** Lays each accepted member's changes over the set so far. The same check twice is a conflict. */
function layers(start: CheckSet, sets: Map<string, CheckSet | null>) {
	const gates = (s: CheckSet) => new Map(s.versions.map((v) => [v.gate_id, v.check]));
	const base = gates(start);
	const taken = new Set<string>();
	let current = new Map(base);
	return {
		checks: () => [...current.values()],
		/** The set with this member, offered to `fits`; kept only when it does. */
		add(id: string, fits: (checks: Bound[]) => boolean) {
			const own = sets.get(id);
			if (!own) return false;
			const mine = gates(own);
			const moved = [...new Set([...base.keys(), ...mine.keys()])].filter(
				(g) => base.get(g)?.key !== mine.get(g)?.key
			);
			if (moved.some((g) => taken.has(g))) return false;
			const next = new Map(current);
			for (const g of moved) {
				const check = mine.get(g);
				if (check) next.set(g, check);
				else next.delete(g);
			}
			if (!fits([...next.values()])) return false;
			for (const g of moved) taken.add(g);
			current = next;
			return true;
		}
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
		checks: Bound[],
		role?: 'base'
	) => Promise<{
		inventory: Bound[];
		inputs: Inputs;
		accept: (tree: string, checks: Bound[]) => boolean;
	}>,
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
		const { rows: changes } = await db.query<Change>(
			"select id,head,intent from delivery.change where id=any($1::bigint[]) and state='checking' order by array_position($1,id)",
			[job.members]
		);
		if (!changes.length || changes.length !== job.members.length)
			throw Error('Incomplete snapshot');
		// Live's modules read the configuration, which the operator sets before this point.
		const { oldVersions, policyPlan, unobserved } = await import('../api/ops/policy-plan');
		const ctx = onPool(db);
		// The verified tip already holds the changes of members nobody observed on live yet.
		const waiting = await unobserved(ctx);
		const start = await policyPlan(ctx, waiting);
		const baseline = await inspect(job.base, start.protected, 'base');
		const set = layers(start, await bring(ctx, waiting, changes));
		const { tip, conflicts, unavailable, tree } = compose(dir, job.base, changes, (tree, id) =>
			set.add(id, (checks) => baseline.accept(tree, checks))
		);
		let fingerprint: string | null = null;
		let tests: string[] = [];
		let policy = job.policy;
		let readings: string | null = null;
		if (tip) {
			const intents = changes.filter((c) => !conflicts.includes(c.id)).map((c) => c.intent);
			const next = await policyPlan(ctx, [...waiting, ...intents]);
			const { inventory, inputs } = await inspect(tip, next.protected);
			const { policy: composed } = plan(set.checks(), inventory);
			if (composed !== next.policy) throw Error('Snapshot policy mismatch');
			tests = plan(next.protected, inventory).candidate.map((g) => g.key);
			const old = await oldVersions(ctx, next, tests, [...waiting, ...intents]);
			const run = plan(next.protected, inventory, old);
			fingerprint = manifest(run, { ...inputs, tree });
			await register(db, run);
			({ policy } = next);
			if (old.length) readings = JSON.stringify(asked(old));
			if ((await publish(job.id, tip)) !== tip) throw Error('Snapshot publication mismatch');
		}
		// The snapshot and the set it is judged by are recorded together, or not at all.
		await ctx.db.transaction(async (t) => {
			await t.query('select delivery.compose($1,$2,$3,$4,$5,$6)', [
				job.id,
				conflicts,
				tip,
				fingerprint,
				tests,
				unavailable
			]);
			await t.query('update delivery.snapshot set policy=$2,readings=$3 where id=$1', [
				job.id,
				policy,
				readings
			]);
		});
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
