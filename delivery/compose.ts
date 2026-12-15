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
	/** Null when the member's tree may join; else why not, in a few plain words (I-484). */
	accept: (tree: string, id: string) => string | null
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
	// I-484: a member a rule keeps out is refused with that rule, never called a conflict.
	const refused: { id: string; why: string }[] = [];
	let tip = base;
	for (const { id, head } of changes) {
		const kind = objects.get(head);
		const tree = kind === 'commit' ? merge(dir, tip, head) : null;
		const why = tree === null ? null : accept(tree, id);
		if (why !== null) refused.push({ id, why });
		else if (!tree) {
			if (kind === 'missing') unavailable.push(id);
			conflicts.push(id);
		}
		if (!tree || why !== null) continue;
		tip = git('commit-tree', tree, '-p', tip, '-p', head, '-m', 'Integrate change ' + id);
	}
	return {
		tip: tip === base ? null : tip,
		conflicts,
		refused,
		unavailable,
		tree: digest('tree', git('rev-parse', tip + '^{tree}'))
	};
}

type Change = Member & { intent: string; name: string };

/**
 * What each member alone makes of the checks at the verified tip. A change Live cannot derive, or
 * one that silently loosens what is in force, belongs to its member: the reason keeps it out.
 */
async function bring(ctx: DbContext, waiting: string[], changes: Change[]) {
	const { checkChanges, policyPlan } = await import('../api/ops/policy-plan');
	const { OpError } = await import('../api/ops/registry');
	const sets = new Map<string, CheckSet | string>();
	for (const { id, intent } of changes) {
		const intents = [...waiting, intent];
		try {
			const next = await policyPlan(ctx, intents);
			const named = await checkChanges(ctx, next, intents);
			const loose = named.find((c) => c.brings.includes(intent) && c.looser);
			sets.set(id, loose ? `its check change for ${loose.name} is looser` : next);
		} catch (error) {
			if (!(error instanceof OpError)) throw error;
			sets.set(id, error.code);
		}
	}
	return sets;
}

/** Lays each accepted member's changes over the set so far. The same check twice is refused. */
function layers(start: CheckSet, sets: Map<string, CheckSet | string>, changes: Change[]) {
	const names = new Map(changes.map((c) => [c.id, c.name]));
	const gates = (s: CheckSet) => new Map(s.versions.map((v) => [v.gate_id, v]));
	const base = gates(start);
	const taken = new Map<string, string>();
	/** I-484: kept out only because an earlier member moves the same gate: no fault of its own. */
	const later = new Set<string>();
	let current = new Map([...base].map(([g, v]) => [g, v.check]));
	return {
		checks: () => [...current.values()],
		later,
		/** The set with this member, offered to `fits`; kept only when nothing speaks against it. */
		add(id: string, fits: (checks: Bound[]) => string | null) {
			const own = sets.get(id);
			if (typeof own !== 'object') return own ?? 'its checks are unknown';
			const mine = gates(own);
			const moved = [...new Set([...base.keys(), ...mine.keys()])].filter(
				(g) => base.get(g)?.check.key !== mine.get(g)?.check.key
			);
			const twice = moved.find((g) => taken.has(g));
			if (twice) {
				later.add(id);
				return `${(mine.get(twice) ?? base.get(twice))!.name} is already changed by ${names.get(taken.get(twice)!)}`;
			}
			const next = new Map(current);
			for (const g of moved) {
				const version = mine.get(g);
				if (version) next.set(g, version.check);
				else next.delete(g);
			}
			const why = fits([...next.values()]);
			if (why !== null) return why;
			for (const g of moved) taken.set(g, id);
			current = next;
			return null;
		}
	};
}

/**
 * I-484: delivery.compose holds every member left out; one a rule keeps out says why. A member that
 * only waits for another's change of the same gate goes back in line, judged again on its own.
 */
async function refuse(
	t: Pick<DbContext['db'], 'query'>,
	snapshot: string,
	out: { id: string; why: string }[],
	later: Set<string>
) {
	// Kept apart from the conflicts, so delivery.rates does not count them as merge conflicts.
	await t.query('update delivery.snapshot set refused=$2 where id=$1', [
		snapshot,
		out.map((r) => r.id)
	]);
	const back = out.filter((r) => later.has(r.id)).map((r) => r.id);
	const returned = await t.query(
		`update delivery.change set state='ready',turn=default,width=1
 where id=any($1::bigint[]) and state='conflict' returning id`,
		[back]
	);
	const refused = out.filter((r) => !later.has(r.id));
	if (returned.length !== back.length) throw Error('Refusal mismatch');
	const marked = await t.query(
		`update delivery.change c set state='refused',reason=r.why
 from jsonb_to_recordset($1::jsonb) r(id bigint,why text) where c.id=r.id and c.state='conflict' returning c.id`,
		// A reason may name paths a candidate chose: it is kept short.
		[JSON.stringify(refused.map((r) => ({ ...r, why: r.why.slice(0, 300) })))]
	);
	if (marked.length !== refused.length) throw Error('Refusal mismatch');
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
		accept: (tree: string, checks: Bound[]) => string | null;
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
			"select c.id,c.head,c.intent,'I-'||i.seq as name from delivery.change c join intent i on i.id=c.intent where c.id=any($1::bigint[]) and c.state='checking' order by array_position($1,c.id)",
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
		const set = layers(start, await bring(ctx, waiting, changes), changes);
		const { tip, conflicts, refused, unavailable, tree } = compose(
			dir,
			job.base,
			changes,
			(tree, id) => set.add(id, (checks) => baseline.accept(tree, checks))
		);
		const out = new Set([...conflicts, ...refused.map((r) => r.id)]);
		let fingerprint: string | null = null;
		let tests: string[] = [];
		let policy = job.policy;
		let readings: string | null = null;
		if (tip) {
			const intents = changes.filter((c) => !out.has(c.id)).map((c) => c.intent);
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
				job.members.filter((id) => out.has(id)),
				tip,
				fingerprint,
				tests,
				unavailable
			]);
			await refuse(t, job.id, refused, set.later);
			await t.query('update delivery.snapshot set policy=$2,readings=$3 where id=$1', [
				job.id,
				policy,
				readings
			]);
		});
		return { id: job.id, members: job.members, tip, conflicts, refused, unavailable };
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
