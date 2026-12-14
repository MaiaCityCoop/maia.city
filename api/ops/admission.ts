import { digest } from '../gates';
import type { Forge, PrFacts } from '../forge';
import { NEED_REVISION } from './needs';
import { GATE_OBLIGATION } from './gate-library';
import { RUNNABLE } from './open-work';
import { OpError, type DbContext } from './registry';

// Hold the policy stable until admit commits. Other admissions can share this lock.
// Read requirements after locking the intent and policy, including concurrent edits.
export async function assertPolicyCoverage(ctx: DbContext, intent: string) {
	const [stream] = await ctx.db.query('SELECT singleton FROM delivery.stream FOR SHARE');
	if (!stream) throw new OpError(403, 'not_admitted');
	const [missing] = await ctx.db.query(
		`SELECT 1 FROM gate_change WHERE intent_id=$1 AND applied_at IS NULL
 UNION ALL
 SELECT 1 FROM (
  SELECT to_id AS id FROM ref WHERE from_id=$1 AND rel='requires'
  UNION SELECT id FROM gate WHERE scope='global' AND state='active'
 ) required LEFT JOIN gate g ON g.id=required.id
 WHERE g.id IS NULL OR (g.state='active' AND g.runner=ANY($2::text[]) AND NOT EXISTS (
   SELECT 1 ${GATE_OBLIGATION}
   JOIN delivery.policy p ON o.key=ANY(p.required)
   JOIN delivery.stream s ON s.policy=p.digest
   WHERE gd.gate_id=g.id AND gd.def_hash=g.def_hash AND gd.runner=g.runner
 )) LIMIT 1`,
		[intent, RUNNABLE]
	);
	if (missing) throw new OpError(400, 'policy_review_required');
}

type Dependency = { id: string; level: string; revision: string | null };
type Member = {
	intent: string;
	head: string;
	branch: string;
	pr: number;
	review: string;
	deps: Dependency[];
	verdict?: Verdict;
};
export type ReviewReader = Pick<Forge, 'pulls'> | null;

/** I-462: the review live recorded for one exact head of one pull request (api/ops/review.ts). */
export type Verdict = {
	id: string;
	session: string | null;
	data: { head: string; verdict: string };
};

/** SQL: that record as jsonb, or null. One verdict decides a head, so there is at most one. */
export const LIVE_VERDICT = (intent: string, head: string, pr: string) =>
	`(select jsonb_build_object('id',v.id,'session',v.session,'data',v.data) from ref rv join trace v on v.id=rv.from_id
 where rv.to_id=${intent} and rv.rel='about' and v.data->>'fact'='review' and v.data->>'head'=${head}
 and v.data->>'pr'=(${pr})::text order by v.seq limit 1)`;

/**
 * The approval of a pull request as it stands now. Live's own verdict decides when there is one: it
 * is bound to the head, the reviewing session and everything the record says, so a changed record or
 * a moved branch is no approval. Without one a person's review on GitHub counts as before. A change
 * asked for on GitHub refuses both.
 */
export function eligibleApproval(facts: PrFacts | undefined, verdict?: Verdict | null) {
	if (facts?.queued !== false) return undefined;
	if (!verdict) return facts.approved;
	const { id, session, data } = verdict;
	if (data.verdict !== 'ready' || !facts.open || facts.open.head !== data.head) return undefined;
	return { ...facts.open, review: `live:${id}:${digest('live-review', [id, session, data])}` };
}

export const admissionDigest = (
	id: string,
	pr: number,
	approval: NonNullable<PrFacts['approved']>,
	deps: Dependency[]
) => digest('review', [id, pr, approval, deps]);

export const dependencies = (
	owner: '$1' | 'm.intent'
) => `select n.need_id as id,n.level,${NEED_REVISION}::text as revision
 from intent_need n where n.intent_id=${owner} order by n.need_id`;

// Preserve missing intents in the result. Losing even one member must fail the whole review.
// Re-read this exact projection under the stream lock after the external lookup. A member names its
// verdict only when live has one: what was signed before I-462 keeps its exact basis.
export const REVIEW_MEMBERS = `(select jsonb_agg(jsonb_build_object(
 'intent',m.intent,'head',m.head,'review',coalesce(c.refreshed_review,m.review),'epoch',c.review_epoch,'pr',i.pr_number,'branch',i.branch,
 'deps',coalesce((select jsonb_agg(d) from (${dependencies('m.intent')}) d),'[]'::jsonb))
 || jsonb_strip_nulls(jsonb_build_object('verdict',${LIVE_VERDICT('m.intent', 'm.head', 'i.pr_number')})) order by m.id)
 from jsonb_to_recordset(delivery.members_through($1::bigint)) as m(id bigint,intent uuid,head text,review text)
 left join delivery.change c on c.id=m.id left join intent i on i.id=m.intent)`;

export async function currentApprovals(forge: ReviewReader, members: Member[] | null) {
	if (
		!forge ||
		!members?.length ||
		members.some(
			(m) =>
				!Number.isSafeInteger(m.pr) || m.pr <= 0 || !m.branch || m.deps.some((d) => !d.revision)
		)
	)
		throw new OpError(403, 'unreviewed_head');
	const approvals: string[] = [];
	for (let offset = 0; offset < members.length; offset += 20) {
		const batch = members.slice(offset, offset + 20);
		const facts = await forge.pulls([...new Set(batch.map((m) => m.pr))], true).catch(() => {
			throw new OpError(403, 'review_unavailable');
		});
		for (const m of batch) {
			const approval = eligibleApproval(facts[m.pr], m.verdict);
			if (!approval?.review || approval.head !== m.head || approval.branch !== m.branch)
				throw new OpError(403, 'unreviewed_head');
			approvals.push(admissionDigest(m.intent, m.pr, approval, m.deps));
		}
	}
	return approvals;
}

export async function assertApproved(
	forge: ReviewReader,
	members: Member[] | null,
	expected?: string[]
) {
	const approvals = await currentApprovals(forge, members);
	const signed = expected ?? members!.map((m) => m.review);
	if (approvals.length !== signed.length || approvals.some((a, i) => a !== signed[i]))
		throw new OpError(403, 'unreviewed_head');
}

// Bind the stored consent to the same proofs and stage at renewal and deployment.
export const RELEASE_CONSENT = `r.consent=encode(sha256(convert_to(jsonb_build_array('maia.city/live',j.id,j.base,
    j.candidate,j.policy,j.manifest,j.artifact,j.proof,j.verdicts,r.staged,r.members)::text,'UTF8')),'hex')`;
