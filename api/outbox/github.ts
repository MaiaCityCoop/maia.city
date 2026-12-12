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
			key: (w) => 'snapshot:' + w.snapshot,
			deliver: async (ctx, w) => {
				const f = await forge();
				if (!f.dispatch) throw Error('no_dispatch');
				const { dispatchSnapshot } = await import('../ops/snapshot');
				return dispatchSnapshot(ctx.db.pool, w.snapshot, f.dispatch);
			}
		},
		pr: {
			first: true,
			key: (w) => `pr:${w.branch}`,
			deliver: async (ctx, { intent, holder, token, ...w }) => {
				const f = await forge();
				const open = f.openPr ?? (await import('../forge')).noOpenPr;
				if (!intent && w.branch === RULE_SCORES_BRANCH && w.files?.length)
					return { number: await open(w) };
				if (!intent || !holder || !token || w.files) return;
				const { currentPrRequest, linkRequestedPr } = await import('../ops/intent-pr');
				if (!(await currentPrRequest(ctx, intent, w.branch, holder, token))) return;
				const number = await open(w);
				await linkRequestedPr(ctx, intent, w.branch, number, holder, token);
				return { number };
			}
		}
	}
});
