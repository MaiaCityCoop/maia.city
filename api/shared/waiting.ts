// I-61: why a card with an open PR waits. No runtime dependencies, so gates can import it.

/**
 * title: a check run's own title (the judge's says what holds it, I-225). waiting: a running check
 * run that has no runner yet (I-366: live holds worker starts on these).
 */
export type PrCheck = {
	name: string;
	state: 'passed' | 'failed' | 'running';
	title?: string;
	waiting?: true;
};
/** I-259: draft, labels, pushed_at and changes_requested are what live's stall sweep reads. */
export type PrFacts = {
	approved?: { branch: string; head: string; review: string };
	conflict: boolean;
	review: boolean;
	queued: boolean;
	checks: PrCheck[];
	draft?: boolean;
	labels?: string[];
	/** When the head commit was committed: a draft silent for an hour has lost its worker. */
	pushed_at?: string;
	changes_requested?: boolean;
	/** I-319: the branch the PR goes into: wait-pr settles a PR into main only after the judge. */
	base?: string;
};

/** The checks main's rulesets require: until all have reported, a PR cannot merge. */
const REQUIRED = ['ci', 'gates / gates'];

const named = (checks: PrCheck[], state: PrCheck['state']) =>
	checks.filter((c) => c.state === state).map((c) => c.name);

/** The first thing in the way, never nothing. */
export function waitingReason(facts: PrFacts | undefined, decision: string | null | undefined) {
	if (decision) return "waits for a person's decision";
	if (!facts) return 'PR state not read';
	if (facts.conflict) return 'merge conflict';
	if (facts.review) return "waits for a person's approval";
	const failed = named(facts.checks, 'failed');
	if (failed.length) return `checks failed: ${failed.join(', ')}`;
	if (facts.queued) return 'queued to merge';
	const running = named(facts.checks, 'running');
	if (running.length) return `checks running: ${running.join(', ')}`;
	const missing = REQUIRED.filter((n) => !facts.checks.some((c) => c.name === n));
	if (missing.length) return `checks missing: ${missing.join(', ')}`;
	return 'checks passed, waiting to merge';
}

/** How a list of waits reads on a trace or a card: "I-1, I-2 (live), I-3 (archived)". */
export const waitText = (waits: { name: string; state: string; level: string }[]) =>
	waits
		.map((w) =>
			w.state === 'archived'
				? `${w.name} (archived)`
				: w.level === 'live'
					? `${w.name} (live)`
					: w.name
		)
		.join(', ');
