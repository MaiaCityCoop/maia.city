// What is left of the old round for checks: the delivery tool itself, which judges everything else,
// is signed alone. The operator can queue that review, never sign it.
import { z } from 'zod';
import { requireLiveDelivery } from './delivery';
import { digest } from '../gates';
import { installChecks } from './policy-activation';
import { policyPlan, registeredPolicy } from './policy-plan';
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

/** Which intent asks for the tool, and the tool of today. Part of the digest, like every word. */
async function about(ctx: DbContext, r: Request) {
	const [intent] = await ctx.db.query<{ name: string; title: string; description: string }>(
		"select 'I-'||seq as name,title,coalesce(description,'') as description from intent where id=$1",
		[r.intent]
	);
	const [tool] = await ctx.db.query<{ runner: string }>('select runner from delivery.stream');
	return { intent: intent ?? null, tool: tool?.runner ?? null };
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
		mode: r.previous ? 'tool' : 'install',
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
	// I-467: checks travel with their intent. Here only the tool changes, over the same set.
	if (stream) {
		if (!r.intent || r.rollback || r.changes.length || r.policy !== stream.policy)
			throw new OpError(400, 'checks_travel');
		await ctx.db.query('update delivery.stream set runner=$1 where singleton', [r.runner]);
		return;
	}
	// The very first signature also brings the first set: nothing is in force to travel beside.
	if (!r.intent || (await policyPlan(ctx, r.intent)).policy !== r.policy)
		throw new OpError(400, 'policy_changed');
	await installChecks(ctx, r.changes, [r.intent], { user: ctx.user.id, sha: r.base });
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
		description: 'Read the delivery tool waiting for the owner, and the one it replaces.',
		input: z.strictObject({}),
		run: pendingPolicy
	}),
	defineOp({
		name: 'policy.challenge',
		kind: 'mutation',
		description: 'Request an owner passkey challenge for this exact review of the delivery tool.',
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
			'Put the reviewed delivery tool to work on an idle Live stream. It changes no check and approves no deployment.',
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
