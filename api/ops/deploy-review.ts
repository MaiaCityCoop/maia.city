import { isDeepStrictEqual } from 'node:util';
import { digest } from '../gates';
import { signedChecks } from './policy-activation';
import { authenticReview, reviewChallenge, reviewProof } from '../review-proof';
import { credential } from '../services';
import { assertApproved, REVIEW_MEMBERS, type ReviewReader } from './admission';
import type { DbContext } from './registry';

// Re-read after the external lookup, without holding database locks across GitHub.
// A replay cannot change the approved receipt. Each host check demands a fresh nonce.
export async function deploymentReview(
	req: Request,
	live: boolean,
	ctx: DbContext,
	forge: ReviewReader
) {
	if (!live) return new Response(null, { status: 404 });
	const key = credential('githubWebhook');
	const raw = await req.text();
	if (raw.length > 1024 || !authenticReview(key, 'request', raw, req.headers.get('x-maia-proof')))
		return new Response(null, { status: 401 });
	try {
		const r = reviewChallenge.parse(JSON.parse(raw));
		const fresh = () => Math.abs(Date.now() - r.at) < 30000;
		if (!fresh()) return new Response(null, { status: 401 });
		const read = async () =>
			(
				await ctx.db.query<{
					members: Parameters<typeof assertApproved>[1];
					approvals?: string[];
					basis?: string;
				}>(
					`select ${REVIEW_MEMBERS} as members,r.signed_payload->'approvals' as approvals,r.signed_payload->>'basis' as basis from delivery.release r
 join delivery.snapshot j on j.id=r.snapshot
 join delivery.stream s on s.runner=j.runner_sha
 where j.id=$1 and j.state='green' and j.candidate=$2 and j.manifest=$3 and j.artifact=$4
 and j.run_id=$5 and s.runner=$6 and r.receipt=$7 and r.signed_at is not null
 and r.observed is null and r.members=delivery.members_through(j.id)
 and r.signed_payload->'members'=r.members`,
					[r.snapshot, r.candidate, r.manifest, r.artifact, r.verifier, r.runner, r.signature]
				)
			)[0];
		const before = await read();
		if (!before || (before.basis && before.basis !== digest('release-basis', before.members)))
			throw Error('Release changed');
		// A set that could not come into force later must never reach live first.
		await signedChecks(ctx, r.snapshot);
		await assertApproved(forge, before.members, before.approvals, true);
		if (!isDeepStrictEqual(before, await read()) || !fresh()) throw Error('Release changed');
		// The UPDATE autocommits before a host can receive permission to write.
		if (
			r.reserve &&
			!(
				await ctx.db.query(
					`update delivery.release set effects='started',renewal=null
 where snapshot=$1 and receipt=$2 and observed is null and members=delivery.members_through($1)
 and ${REVIEW_MEMBERS}=$3::jsonb returning snapshot`,
					[r.snapshot, r.signature, JSON.stringify(before.members)]
				)
			).length
		)
			throw Error('Release changed');
		return new Response(null, {
			status: 204,
			headers: { 'cache-control': 'no-store', 'x-maia-proof': reviewProof(key, 'approved', raw) }
		});
	} catch {
		return new Response(null, { status: 409 });
	}
}
