import { digest } from '../gates';
import type { Forge, PrFacts } from '../forge';
import { NEED_REVISION } from './needs';
import { OpError } from './registry';

type Dependency = { id: string; level: string; revision: string | null };
type Member = {
	intent: string;
	head: string;
	branch: string;
	pr: number;
	review: string;
	deps: Dependency[];
};
export type ReviewReader = Pick<Forge, 'pulls'> | null;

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
// Re-read this exact projection under the stream lock after the external lookup.
export const REVIEW_MEMBERS = `(select jsonb_agg(jsonb_build_object(
 'intent',m.intent,'head',m.head,'review',m.review,'pr',i.pr_number,'branch',i.branch,
 'deps',coalesce((select jsonb_agg(d) from (${dependencies('m.intent')}) d),'[]'::jsonb)) order by m.id)
 from jsonb_to_recordset(delivery.members_through($1::bigint)) as m(id bigint,intent uuid,head text,review text)
 left join intent i on i.id=m.intent)`;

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
			const approval = facts[m.pr]?.approved;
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
