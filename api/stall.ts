// Read-only stall signals. Neither the watcher nor a check title dispatches work.
import type { PrSnapshot } from './shared';
export const PERSON = 'needs-person';
/** A draft with no push this long may need attention. */
export const QUIET_MS = 60 * 60_000;
const FAILED = ['failure', 'timed_out', 'cancelled', 'action_required'];
/** needs()'s reasons other than a failed check (that one names the check), for whoever sorts them. */
export const WHY = {
	conflict: 'it conflicts with main',
	composition: 'Live could not compose the reviewed revision',
	review: 'a review asked for changes',
	quiet: 'no recent push'
} as const;

/** What the sweep knows of one PR. */
export type PrFacts = {
	number: number;
	draft: boolean;
	labels: string[];
	mergeable: string | null;
	pushedAt: string;
	checks: { name: string; conclusion: string | null }[];
	openTodos?: boolean;
	revision?: PrSnapshot['revision'];
	changesRequested: boolean;
	/** The intent live links to this PR and whether a session holds its claim; null: none. */
	intent: Linked | null;
};

/** What live says of one PR's intent. */
export type Linked = { name: string; held: boolean };

export function needs(pr: PrFacts, now: number): string | null {
	if (pr.revision === 'verified' || !pr.intent || pr.intent.held || pr.labels.includes(PERSON))
		return null;
	if (pr.revision === 'failed' || pr.revision === 'paused')
		return `Live verification ${pr.revision}`;
	if (pr.revision === 'conflict') return WHY.composition;
	const failed = pr.checks.find((c) => FAILED.includes(c.conclusion ?? ''));
	if (failed) return `${failed.name} ${failed.conclusion}`;
	if (pr.mergeable === 'dirty') return WHY.conflict;
	if (pr.changesRequested) return WHY.review;
	const waits = pr.draft || pr.openTodos;
	if (waits && now - Date.parse(pr.pushedAt) > QUIET_MS) return WHY.quiet;
	return null;
}
