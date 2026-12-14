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
	live?: LiveReview;
	/** A question waits for a person: nothing goes further until it is answered. */
	question?: true;
	/** A later commit of the same intent took its place. */
	superseded?: true;
};
export type ReviewReader = Pick<Forge, 'pulls'> | null;

/** I-462: the newest READY of an intent, the one verdict on it, and whether it was taken back since. */
export type LiveReview = {
	ready: string;
	head: string;
	pr: number;
	taken: boolean;
	verdict?: { id: string; session?: string; data: { verdict: string } };
};

/**
 * SQL: that record as jsonb, or null for an intent nobody said READY for. Only the newest READY
 * counts. An older one is void with its verdict, whatever it said and whichever commit it named. One
 * that was taken back stays void: giving it on again asks for a new READY and a new verdict.
 */
export const LIVE_REVIEW = (intent: string) =>
	`(select jsonb_strip_nulls(jsonb_build_object('ready',s.id,'head',s.data->'head','pr',s.data->'pr','taken',
 coalesce((select max(w.seq) from ref rw join trace w on w.id=rw.from_id where rw.to_id=${intent} and rw.rel='about'
  and w.data->>'fact' in ('taken','stop'))>s.seq,false),
 'verdict',(select jsonb_build_object('id',v.id,'session',v.session,'data',v.data) from ref rv join trace v on v.id=rv.from_id
  where rv.to_id=${intent} and rv.rel='about' and v.data->>'fact'='review' and v.data->>'of'=s.id::text order by v.seq desc limit 1)))
 from ref rs join trace s on s.id=rs.from_id where rs.to_id=${intent} and rs.rel='about' and s.data->>'fact'='ready'
 order by s.seq desc limit 1)`;

/**
 * The approval of a pull request as it stands now. Once somebody said READY, live's own review decides
 * alone: bound to the head, the pull request, the reviewing session and everything the record says,
 * so a changed record or a moved branch is no approval. An intent without a READY still counts a
 * person's review on GitHub. A change asked for on GitHub refuses both.
 */
export function eligibleApproval(facts: PrFacts | undefined, pr: number, live?: LiveReview | null) {
	if (facts?.queued !== false) return undefined;
	if (!live) return facts.approved;
	const { verdict, head, taken } = live;
	if (taken || verdict?.data.verdict !== 'ready') return undefined;
	if (live.pr !== pr || facts.open?.head !== head) return undefined;
	const seal = digest('live-review', [verdict.id, verdict.session ?? null, verdict.data]);
	return { ...facts.open, review: `live:${verdict.id}:${seal}` };
}

export const admissionDigest = (
	id: string,
	pr: number,
	approval: NonNullable<PrFacts['approved']>,
	deps: Dependency[]
) => digest('review', [id, pr, approval, deps]);

export const DEPENDENCIES = `select n.need_id as id,n.level,${NEED_REVISION}::text as revision
 from intent_need n where n.intent_id=$1 order by n.need_id`;

/**
 * What member c needed, by the revision it was admitted with. A verified prerequisite whose repair
 * took its place, and is verified itself, still counts: the repair contains it.
 */
const PINNED = `select n.need_id as id,n.level,coalesce((select p.id from delivery.change p
  where p.intent=n.need_id and p.id=any(c.needs) and p.state='superseded'
  and exists(select from delivery.snapshot g where g.state='green' and p.id=any(g.members) and p.id<>all(g.conflicts))
  and exists(select from delivery.board h where h.intent=p.intent and h.state='verified' and h.id>p.id) limit 1),
 ${NEED_REVISION})::text as revision from intent_need n where n.intent_id=m.intent order by n.need_id`;

// Preserve missing intents in the result. Losing even one member must fail the whole review.
// Re-read this exact projection under the stream lock after the external lookup. A member names its
// READY and an open question only when there is one: what was signed before I-462 keeps its basis.
export const REVIEW_MEMBERS = `(select jsonb_agg(jsonb_build_object(
 'intent',m.intent,'head',m.head,'review',coalesce(c.refreshed_review,m.review),'epoch',c.review_epoch,'pr',i.pr_number,'branch',i.branch,
 'deps',coalesce((select jsonb_agg(d) from (${PINNED}) d),'[]'::jsonb))
 || jsonb_strip_nulls(jsonb_build_object('live',${LIVE_REVIEW('m.intent')},
 'superseded',case when c.state='superseded' then true end,
 'question',case when i.needs_decision is not null then true end)) order by m.id)
 from jsonb_to_recordset(delivery.members_through($1::bigint)) as m(id bigint,intent uuid,head text,review text)
 left join delivery.change c on c.id=m.id left join intent i on i.id=m.intent)`;

/**
 * What a signature is bound to beside the approvals themselves. Who reviewed and whether a question
 * is open is checked fresh at every stage, so a review given again can be signed again.
 */
export const releaseBasis = (members: Member[] | null) =>
	digest('release-basis', members?.map(({ live: _live, question: _question, ...m }) => m) ?? null);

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
			// The repair speaks for the commit it contains. It is checked itself, in this same release.
			if (m.superseded && members.some((h) => h.intent === m.intent && !h.superseded)) {
				approvals.push(m.review);
				continue;
			}
			const approval = m.question ? undefined : eligibleApproval(facts[m.pr], m.pr, m.live);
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
