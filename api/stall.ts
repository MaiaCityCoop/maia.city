// Read-only stall signals. Neither the watcher nor a check title dispatches work.
import type { PrSnapshot } from './shared';

/** I-484: live refused the change's checks; its card and repair note name the rule. */
const REFUSED = 'live refused it: see the reason on the card';
export const PERSON = 'needs-person';
/** A draft with no push this long may need attention. */
export const QUIET_MS = 60 * 60_000;
const FAILED = ['failure', 'timed_out', 'cancelled', 'action_required'];
/** needs()'s reasons other than a failed check (that one names the check), for whoever sorts them.
 * I-484: no conflict GitHub reports against main: live judges conflicts against the verified base. */
export const WHY = {
	refused: REFUSED,
	composition: 'Live could not compose the reviewed revision',
	review: 'a review asked for changes',
	quiet: 'no recent push'
} as const;

/** What the sweep knows of one PR. */
export type PrFacts = {
	number: number;
	draft: boolean;
	labels: string[];
	pushedAt: string;
	checks: { name: string; conclusion: string | null }[];
	openTodos?: boolean;
	/** Live's open question to a person (intent.ask): the PR waits for the answer. */
	question?: string | null;
	revision?: PrSnapshot['revision'];
	changesRequested: boolean;
	/** The intent live links to this PR and whether a session holds its claim; null: none. */
	intent: Linked | null;
};

/** What live says of one PR's intent. */
export type Linked = { name: string; held: boolean };

export function needs(pr: PrFacts, now: number): string | null {
	const waitsOnPerson = !!pr.question || pr.labels.includes(PERSON);
	if (pr.revision === 'verified' || !pr.intent || pr.intent.held || waitsOnPerson) return null;
	if (pr.revision === 'failed' || pr.revision === 'paused')
		return `Live verification ${pr.revision}`;
	if (pr.revision === 'conflict') return WHY.composition;
	if (pr.revision === 'refused') return WHY.refused;
	const failed = pr.checks.find((c) => FAILED.includes(c.conclusion ?? ''));
	if (failed) return `${failed.name} ${failed.conclusion}`;
	if (pr.changesRequested) return WHY.review;
	const waits = pr.draft || pr.openTodos;
	if (waits && now - Date.parse(pr.pushedAt) > QUIET_MS) return WHY.quiet;
	return null;
}
