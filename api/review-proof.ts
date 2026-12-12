// The deployment host and Live both hold the GitHub webhook credential. Derive
// an independent domain for deployment review and reservation; neither message is a webhook.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
const sha = z.string().regex(/^[a-f0-9]{40}$/);
const hex = z.string().regex(/^[a-f0-9]{64}$/);
export const reviewTarget = z.object({
	snapshot: z.string().regex(/^[1-9][0-9]{0,18}$/),
	candidate: sha,
	manifest: hex,
	artifact: hex,
	verifier: z.string().regex(/^[1-9][0-9]{0,18}$/),
	runner: sha,
	signature: hex
});
export const reviewChallenge = reviewTarget
	.extend({ reserve: z.boolean(), nonce: z.uuid(), at: z.number().int() })
	.strict();

export function reviewProof(secret: string, kind: 'request' | 'approved', raw: string) {
	if (!secret) throw Error('Missing review credential');
	return createHmac('sha256', secret)
		.update('maia.city/deployment-review/v1\0' + kind + '\0')
		.update(raw)
		.digest('hex');
}
export function authenticReview(
	secret: string,
	kind: 'request' | 'approved',
	raw: string,
	proof: string | null
) {
	return (
		!!secret &&
		!!proof &&
		hex.safeParse(proof).success &&
		timingSafeEqual(Buffer.from(proof), Buffer.from(reviewProof(secret, kind, raw)))
	);
}
