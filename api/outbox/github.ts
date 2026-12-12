// The outbox's GitHub adapter (I-249): checks, workflow dispatches, auto-merge (I-251) and the
// healing pass's actions (I-252), intent PRs (I-299), reverts (I-321) and the pipeline actor's
// survey (I-266), under GitHub's limits for content-creating requests.
import { CAPACITY } from '../capacity';
import type { AutoMerge, Check, PrWrite } from '../forge';
import type { RevertWrite } from '../forge-revert';
import type { Action } from '../reconcile';
import { adapter } from './adapter';

/** GitHub's sends per window, below its secondary limits (api/capacity.ts, I-368). */
export const BUDGET = CAPACITY.github.writes;

type Heal = Exclude<Action, { do: 'alarm' }>;
export type GithubWrite =
	| { kind: 'check'; check: Check }
	| { kind: 'dispatch'; snapshot: string }
	/** I-251: switch a PR's auto-merge on (or merge it when it is already clean). */
	| { kind: 'automerge'; pr: AutoMerge }
	/** I-252: one action of the healing pass (re-run, cancel, start, reopen, land, drop). */
	| { kind: 'heal'; action: Heal }
	/** I-299: an intent's PR, opened or updated; one per branch. */
	| ({ kind: 'pr'; intent?: string } & PrWrite)
	/** I-321: the revert of a commit a red main or a red train blamed; one per commit. */
	| ({ kind: 'revert' } & RevertWrite)
	/** I-266: the pipeline actor's survey; its answer goes back to the actor. */
	| { kind: 'survey' };

/** What one healing action is about: a run, a PR, or a workflow on a branch. */
const healSubject = (a: Heal) =>
	a.do === 'promote'
		? 'promote:' + a.to + ':' + a.sha
		: a.do === 'rerun' || a.do === 'cancel'
			? `${a.do}:${a.run}`
			: a.do === 'dispatch'
				? `dispatch:${a.workflow}@${a.ref}`
				: `${a.do}:${a.pr}`;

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
		automerge: {
			first: true,
			key: (w) => `automerge:${w.pr.number}`,
			deliver: async (_ctx, w) => {
				const f = await forge();
				if (!f.autoMerge) throw new Error('no_auto_merge');
				return f.autoMerge(w.pr);
			}
		},
		heal: {
			key: (w) => `heal:${healSubject(w.action)}`,
			deliver: async (ctx, w) => {
				if (
					w.action.do === 'promote' &&
					w.action.to === 'live' &&
					w.action.sha !== (await (await import('../ops/pipeline-survey')).latestSigned(ctx))
				)
					return;
				const f = await forge();
				if (!f.heal) throw new Error('no_heal');
				return f.heal(w.action);
			}
		},
		pr: {
			first: true,
			key: (w) => `pr:${w.branch}`,
			deliver: async (ctx, { intent, ...w }) => {
				const f = await forge();
				const number = await (f.openPr ?? (await import('../forge')).noOpenPr)(w);
				if (intent)
					await (await import('../ops/intent-pr')).linkRequestedPr(ctx, intent, w.branch, number);
				return { number };
			}
		},
		revert: {
			key: (w) => `revert:${w.sha}`,
			deliver: async (_ctx, w) => {
				const f = await forge();
				if (!f.revert) throw new Error('no_revert');
				return f.revert({ sha: w.sha, pr: w.pr, intent: w.intent, gates: w.gates });
			}
		},
		survey: {
			key: () => 'survey:pipeline',
			deliver: async (ctx) => {
				await forge();
				return (await import('../ops/pipeline-survey')).survey(ctx);
			}
		}
	}
});
