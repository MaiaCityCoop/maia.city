// The operator can queue a review, never sign it. Only a verified owner can
// change the Live registry and its cursor, together in one short transaction.
import { z } from 'zod';
import { requireLiveDelivery } from './delivery';
import { digest, restore } from '../gates';
import { policyPlan } from './policy-plan';
import { defineOp, OpError, one, type DbContext, type OpContext } from './registry';
import { transaction } from './tx';
import { issueReview, verifyReview, type ReviewChallenge } from './passkey';

type Request = ReviewChallenge & {
	id: string;
	intent: string | null;
	base: string;
	runner: string;
	policy: string;
	previous: string | null;
	predecessor: string | null;
	rollback: string | null;
	changes: { id: string; name: string; before: string | null; after: string | null }[];
};

export async function registeredPolicy(ctx: DbContext, policy: string) {
	const [registry] = await ctx.db.query<Parameters<typeof restore>[0]>(
		`select p.digest as policy,p.required::text[] as required,'{}'::text[] as extra,
 jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec)) as definitions
 from delivery.policy p join delivery.obligation o on o.key=any(p.required)
 where p.digest=$1 group by p.digest,p.required`,
		[policy]
	);
	if (!registry) throw new OpError(400, 'missing_policy');
	return restore(registry);
}

// What the hashes mean, in words. It is part of the digest: words changed after the owner read them
// are another review, which Live refuses. An installed gate keeps the title its last signature
// gave it; the path comes from the definition itself.
async function about(ctx: DbContext, r: Request) {
	const [intent] = await ctx.db.query<{ name: string; title: string; description: string }>(
		"select 'I-'||seq as name,title,coalesce(description,'') as description from intent where id=$1",
		[r.intent]
	);
	const [today] = await ctx.db.query<{ checks: number }>(
		'select cardinality(required) as checks from delivery.policy where digest=$1',
		[r.previous]
	);
	const [tool] = await ctx.db.query<{ runner: string }>(
		'select runner from delivery.policy_request where id=$1',
		[r.predecessor]
	);
	const gates = await ctx.db.query<{
		id: string;
		title: string;
		renamed: string | null;
		path: string | null;
		before: string | null;
		after: string | null;
	}>(
		`select g.id,case when e.before is null then coalesce(a.title,g.title) else g.title end as title,
 case when e.before is not null and a.title<>g.title then a.title end as renamed,
 coalesce(a.spec,b.spec)->>'path' as path,b.rule as before,a.rule as after
 from jsonb_to_recordset($1::jsonb) as e(id uuid,before text,after text) join gate g on g.id=e.id
 left join gate_def b on b.gate_id=e.id and b.def_hash=e.before
 left join gate_def a on a.gate_id=e.id and a.def_hash=e.after order by g.seq`,
		[JSON.stringify(r.changes)]
	);
	return {
		intent: intent ?? null,
		checks: today?.checks ?? null,
		tool: tool?.runner ?? null,
		gates
	};
}

async function review(ctx: DbContext, id?: string) {
	requireLiveDelivery();
	if (id) await ctx.db.query("select pg_advisory_xact_lock(hashtextextended('delivery.policy',0))");
	const [r] = await ctx.db.query<Request>(
		`select id,intent,base,runner,policy,previous,predecessor,rollback,changes,
 nonce,challenge,challenge_user,challenge_expires
 from delivery.policy_request where signed_at is null and cancelled_at is null`
	);
	if (!r || (id && id !== r.id)) return null;
	const verified = await registeredPolicy(ctx, r.policy);
	const { challenge, nonce, challenge_user, challenge_expires, ...data } = r;
	const payload = {
		...data,
		checks: verified.required.length,
		mode: r.rollback ? 'rollback' : r.previous ? 'rotate' : 'install',
		about: await about(ctx, r)
	};
	const summary = { ...payload, digest: digest('live-policy', payload) };
	return {
		summary,
		proof: { challenge, nonce, challenge_user, challenge_expires, digest: summary.digest }
	};
}

// Both the trusted staging transaction and the owner see this exact payload.
// Challenge material stays private to the signing ceremony.
export async function pendingPolicy(ctx: DbContext) {
	return (await review(ctx))?.summary ?? null;
}

async function current(ctx: OpContext, id: string) {
	const r = await review(ctx, id);
	if (!r) throw new OpError(400, 'stale_policy');
	return r;
}

type Summary = NonNullable<Awaited<ReturnType<typeof review>>>['summary'];
async function installChanges(ctx: OpContext, r: Summary) {
	const changes = JSON.stringify(r.changes);
	const installed = await ctx.db.query(
		`
 with edits as (select id,before,after from jsonb_to_recordset($1::jsonb) as e(id uuid,before text,after text))
 update gate g set state=case when e.after is null then 'retired' else 'active' end,
 def_hash=d.def_hash,runner=d.runner,spec=d.spec,rule=d.rule,
 title=coalesce(d.title,g.title),description=coalesce(d.description,g.description),
 activated_by=$2,activated_at=now(),updated_at=now()
 from edits e join gate_def d on d.gate_id=e.id and d.def_hash=coalesce(e.after,e.before)
 where g.id=e.id and (case when g.state='active' then g.def_hash end) is not distinct from e.before returning g.id`,
		[changes, ctx.user.id]
	);
	if (installed.length !== r.changes.length) throw new OpError(400, 'gate_changed');
	if (r.intent)
		await ctx.db.query(
			`
 update gate_change c set applied_at=now(),applied_sha=$3,prev_def_hash=e.before,
 prev_state=case when e.before is null then 'draft' else 'active' end
 from jsonb_to_recordset($1::jsonb) as e(id uuid,before text)
 where c.intent_id=$2 and c.gate_id=e.id and c.applied_at is null`,
			[changes, r.intent, r.base]
		);
}

async function apply(ctx: OpContext, r: Summary) {
	// Never move the cursor back or invalidate admitted work. The initial insert
	// additionally holds the database fence against unsent legacy effects.
	await ctx.db.query(
		'lock table delivery.change, delivery.policy, delivery.obligation, gate, gate_change, gate_def, baseline, release in share row exclusive mode nowait'
	);
	const [stream] = await ctx.db.query<{
		verified: string;
		policy: string;
		runner: string;
		active: string | null;
	}>('select verified,policy,runner,active from delivery.stream for update nowait');
	const [prior] = await ctx.db.query<{
		id: string;
		policy: string;
		runner: string;
		predecessor: string | null;
		base: string;
	}>(
		'select id,base,policy,runner,predecessor from delivery.policy_request where signed_at is not null order by signed_at desc limit 1'
	);
	if (
		(prior?.id ?? null) !== r.predecessor ||
		(stream?.policy ?? null) !== r.previous ||
		(stream &&
			(stream.active ||
				stream.verified !== r.base ||
				stream.runner !== prior?.runner ||
				stream.policy !== prior?.policy))
	)
		throw new OpError(400, 'stale_policy_base');
	const [busy] =
		await ctx.db.query(`select 1 where exists(select from release where state='pending')
 or exists(select from delivery.change where state in ('ready','checking'))
 or exists(select from delivery.snapshot where state='green' and id>coalesce((select max(snapshot) from delivery.release where observed is not null),0))`);
	if (busy) throw new OpError(400, 'delivery_busy');
	if (r.intent) {
		if (
			!(
				await ctx.db.query(
					'select 1 from delivery.policy_request where id=$1 and changes=delivery.policy_changes(intent)',
					[r.id]
				)
			).length ||
			(await policyPlan(ctx, r.intent)).policy !== r.policy
		)
			throw new OpError(400, 'policy_changed');
	} else {
		if (
			!r.rollback ||
			prior?.predecessor !== r.rollback ||
			prior.base !== r.base ||
			!(
				await ctx.db.query(
					`select 1 from delivery.policy_request where id=$1 and runner=$2 and policy=$3 and receipt is not null and base=$4`,
					[r.rollback, r.runner, r.policy, r.base]
				)
			).length
		)
			throw new OpError(400, 'invalid_rollback');
	}
	await installChanges(ctx, r);
	if (stream)
		await ctx.db.query('update delivery.stream set runner=$1,policy=$2 where singleton', [
			r.runner,
			r.policy
		]);
	else
		await ctx.db.query('insert into delivery.stream(verified,runner,policy) values($1,$2,$3)', [
			r.base,
			r.runner,
			r.policy
		]);
}

export const policyOps = [
	defineOp({
		name: 'policy.pending',
		kind: 'query',
		description:
			'Read the exact pending Live verification policy and gate changes, with their titles and rules under about.',
		input: z.strictObject({}),
		run: pendingPolicy
	}),
	defineOp({
		name: 'policy.challenge',
		kind: 'mutation',
		description: 'Request an owner passkey challenge for this exact policy digest.',
		input: z.strictObject({ id: z.uuid(), digest: z.string().regex(/^[a-f0-9]{64}$/) }),
		run: (outer, i) =>
			transaction(outer, async (ctx) => {
				const { summary } = await current(ctx, i.id);
				const options = await issueReview(ctx, summary.digest, i.digest);
				await ctx.db.query(
					`update delivery.policy_request set nonce=$2,challenge=$3,challenge_user=$4,
 challenge_expires=now()+make_interval(secs=>$5) where id=$1`,
					[i.id, options.nonce, options.challenge, ctx.user.id, options.timeout / 1000]
				);
				return options;
			})
	}),
	defineOp({
		name: 'policy.sign',
		kind: 'mutation',
		description:
			'Install the exact reviewed policy on an idle Live stream. This never approves a deployment.',
		input: z.strictObject({ id: z.uuid(), response: z.record(z.string(), z.unknown()) }),
		run: (outer, i) =>
			transaction(outer, async (ctx) => {
				const { summary, proof } = await current(ctx, i.id);
				const credential = await verifyReview(ctx, proof, i.response);
				await apply(ctx, summary);
				const receipt = digest('policy-approval', [
					summary.digest,
					proof.nonce,
					ctx.user.id,
					credential,
					i.response
				]);
				await one(
					ctx.db.query(
						`update delivery.policy_request set receipt=$2,signed_at=clock_timestamp(),signed_by=$3,
 credential_id=$4,assertion=$5,signed_payload=$6 where id=$1 and signed_at is null and cancelled_at is null
 and challenge_expires>clock_timestamp() returning id`,
						[
							i.id,
							receipt,
							ctx.user.id,
							credential,
							JSON.stringify(i.response),
							JSON.stringify(summary)
						]
					),
					'stale_policy'
				);
				return { receipt };
			})
	})
];
