import { RULE_SCORES_BRANCH } from '../forge-pr';
import { CAPACITY } from '../capacity';
import type { PrWrite } from '../forge';
import { adapter } from './adapter';

/** GitHub's sends per window, below its secondary limits (api/capacity.ts, I-368). */
export const BUDGET = CAPACITY.github.writes;

// A legacy lease may have reached GitHub before the cutover. Preserve it for review.
export const VALID_REQUEST = "(kind<>'pr' OR delivery.valid_pr(forge_outbox))";

// Match forge_outbox_pending. Retain proven pre-send failures without blocking
// the next request. An ambiguous send still owns the key.
export const PENDING_WRITE = `sent_at IS NULL AND (kind <> 'pr' OR error IS DISTINCT FROM 'stale_before_send'
 OR body->>'intent' IS NULL OR body->>'holder' IS NULL OR body->>'token' IS NULL
 OR parked_at IS NULL OR task IS NOT NULL)`;

export type GithubWrite =
	| { kind: 'dispatch'; snapshot: string }
	| ({
			kind: 'pr';
			holder?: string;
			token?: number;
			intent?: string;
	  } & PrWrite);

const forge = (ctx: import('../ops/registry').OpContext) => {
	const f = ctx.ports.forge;
	if (!f) throw new Error('no_forge');
	return f;
};

export const github = adapter<GithubWrite>({
	budget: BUDGET,
	reachable: (ctx) => !!ctx.ports.forge,
	kinds: {
		dispatch: {
			first: true,
			requiresCommit: true,
			key: (w) => 'snapshot:' + w.snapshot,
			deliver: async (ctx, w, id) => {
				const f = forge(ctx);
				const { dispatchSnapshot, reconcileDispatch } = await import('../ops/snapshot');
				try {
					if (await dispatchSnapshot(ctx.db.pool, w.snapshot, f.dispatch)) return true;
				} catch (error) {
					return reconcileDispatch(ctx.db.pool, id, w.snapshot, error);
				}
				return reconcileDispatch(ctx.db.pool, id, w.snapshot);
			}
		},
		pr: {
			first: true,
			requiresCommit: true,
			key: (w) => 'pr:' + w.branch,
			deliver: async (ctx, w, id) => {
				const { openPr } = forge(ctx);
				if (!w.intent && w.branch === RULE_SCORES_BRANCH && w.files?.length)
					return { number: await openPr(w) };
				const { deliverRequestedPr } = await import('../ops/intent-pr');
				return deliverRequestedPr(ctx, id, w, openPr);
			}
		}
	}
});
