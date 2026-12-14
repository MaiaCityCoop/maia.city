// I-467: the signed set of checks comes into force with the observed release, in its transaction.
// The same comparison runs before the deployment may begin, so a set that could not come into force
// is found while live still runs the old code.
import { digest } from '../gates';
import { checkChanges, policyPlan, unobserved, type CheckChange } from './policy-plan';
import { OpError, type DbContext } from './registry';

type Pins = { force: string; next: string; signed_payload: { checks?: CheckChange[] } | null };
const moves = (checks: Pick<CheckChange, 'id' | 'before' | 'after'>[]) =>
	digest(
		'check-moves',
		checks
			.map((c) => [c.id, ...[c.before, c.after].map((v) => [v?.key ?? null, v?.def_hash ?? null])])
			.sort((a, b) => String(a[0]).localeCompare(String(b[0])))
	);

/** The checks this release changes, only if they are exactly the ones the signature covers. */
export async function signedChecks(ctx: DbContext, snapshot: string) {
	const [pins] = await ctx.db.query<Pins>(
		`select s.policy as force,j.policy as next,r.signed_payload from delivery.stream s
 cross join delivery.release r join delivery.snapshot j on j.id=r.snapshot where j.id=$1`,
		[snapshot]
	);
	const signed = pins?.signed_payload?.checks ?? [];
	if (!pins || (pins.force !== pins.next && !signed.length))
		throw new OpError(400, 'unsigned_checks');
	const intents = await unobserved(ctx, snapshot);
	if (pins.force === pins.next && !signed.length)
		return { changes: [], intents, force: pins.force };
	const next = await policyPlan(ctx, intents);
	const changes = await checkChanges(ctx, next, intents);
	if (next.policy !== pins.next || moves(changes) !== moves(signed))
		throw new OpError(400, 'unsigned_checks');
	return { changes, intents, force: pins.force };
}

type Move = { id: string; before: string | null; after: string | null };
/** Moves gates to their new version and closes the proposals of these intents. */
export async function installChecks(
	ctx: DbContext,
	changes: Move[],
	intents: string[],
	by: { user: string | null; sha: string }
) {
	await ctx.db.query(
		`update gate_change c set applied_at=now(),applied_sha=$2,
 prev_def_hash=case when g.state='active' then g.def_hash end,prev_state=g.state
 from gate g where c.gate_id=g.id and c.intent_id=any($1::uuid[]) and c.applied_at is null`,
		[intents, by.sha]
	);
	const installed = await ctx.db.query(
		`with edits as (select id,before,after from jsonb_to_recordset($1::jsonb) as e(id uuid,before text,after text))
 update gate g set state=case when e.after is null then 'retired' else 'active' end,
 def_hash=d.def_hash,runner=d.runner,spec=d.spec,rule=d.rule,
 title=coalesce(d.title,g.title),description=coalesce(d.description,g.description),
 activated_by=$2,activated_at=now(),updated_at=now()
 from edits e join gate_def d on d.gate_id=e.id and d.def_hash=coalesce(e.after,e.before)
 where g.id=e.id and (g.state<>'active' or e.before is null or g.def_hash=e.before) returning g.id`,
		[JSON.stringify(changes), by.user]
	);
	if (installed.length !== changes.length) throw new OpError(400, 'gate_changed');
}

/**
 * Called in the observation's transaction, before the set in force moves. The history row lets the
 * next tool signature see which set is in force, and by whose signature.
 */
export async function activateChecks(
	ctx: DbContext,
	snapshot: string,
	{ changes, intents, force }: Awaited<ReturnType<typeof signedChecks>>
) {
	const [r] = await ctx.db.query<{ candidate: string; policy: string; signed_by: string }>(
		`select j.candidate,j.policy,r.signed_by from delivery.release r
 join delivery.snapshot j on j.id=r.snapshot where j.id=$1`,
		[snapshot]
	);
	const edits = changes.map((c) => ({
		id: c.id,
		name: c.name,
		before: c.before?.def_hash ?? null,
		after: c.after?.def_hash ?? null
	}));
	await installChecks(ctx, edits, intents, { user: r.signed_by, sha: r.candidate });
	if (!edits.length) return;
	await ctx.db.query(
		`insert into delivery.policy_request(intent,base,runner,policy,previous,predecessor,changes,
 signed_by,credential_id,signed_at,receipt)
 select $2,$3,s.runner,$4,$5,(select id from delivery.policy_request where signed_at is not null
 order by signed_at desc limit 1),$6,r.signed_by,r.credential_id,r.signed_at,r.receipt
 from delivery.release r cross join delivery.stream s where r.snapshot=$1`,
		[
			snapshot,
			changes.flatMap((c) => c.brings)[0] ?? intents[0],
			r.candidate,
			r.policy,
			force,
			JSON.stringify(edits)
		]
	);
}
