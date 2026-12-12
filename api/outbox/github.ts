import { RULE_SCORES_BRANCH } from '../forge-pr';
import { CAPACITY } from '../capacity';
import type { Check, PrWrite } from '../forge';
import { adapter } from './adapter';

/** GitHub's sends per window, below its secondary limits (api/capacity.ts, I-368). */
export const BUDGET = CAPACITY.github.writes;

export type GithubWrite =
	| { kind: 'check'; check: Check }
	| { kind: 'dispatch'; snapshot: string }
	| ({ kind: 'pr'; holder?: string; token?: number; intent?: string } & PrWrite);

const forge = async () => {
	const f = (await import('../forge')).getForge();
	if (!f) throw new Error('no_forge');
	return f;
};

export const github = adapter<GithubWrite>({
	budget: BUDGET,
	reachable: async () => !!(await import('../forge')).getForge(),
	kinds: {
		check: {
			first: true,
			key: (w) => `check:${w.check.sha}:${w.check.name}`,
			deliver: async (_ctx, w) => (await forge()).check(w.check)
		},
		dispatch: {
			first: true,
			requiresCommit: true,
			key: (w) => 'snapshot:' + w.snapshot,
			deliver: async (ctx, w, id) => {
				const f = await forge();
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
				const { openPr } = await forge();
				if (!w.intent && w.branch === RULE_SCORES_BRANCH && w.files?.length)
					return { number: await openPr(w) };
				const { deliverRequestedPr } = await import('../ops/intent-pr');
				return deliverRequestedPr(ctx, id, w, openPr);
			}
		}
	}
});
