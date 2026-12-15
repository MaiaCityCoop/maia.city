// I-61: why a card with an open PR waits. No runtime dependencies, so gates can import it.

export type PrCheck = {
	name: string;
	state: 'passed' | 'failed' | 'running';
	title?: string;
	waiting?: true;
};
/** I-259: draft, labels, pushed_at and changes_requested are what live's stall sweep reads. */
export type PrFacts = {
	/** Fresh review lookup only. Missing approval never implies closure. */
	closed?: { branch: string; head: string };
	approved?: { branch: string; head: string; review: string };
	/** Fresh lookup only: open into main, no draft, nobody refused it. Live's own review binds to it. */
	open?: { branch: string; head: string };
	/** GitHub's word about main. Stored and shown nowhere as a reason (I-486): live checks the base. */
	conflict: boolean;
	review: boolean;
	queued: boolean;
	checks: PrCheck[];
	draft?: boolean;
	labels?: string[];
	/** When the head commit was committed: a draft silent for an hour has lost its worker. */
	pushed_at?: string;
	changes_requested?: boolean;
	base?: string;
};

export type PrSnapshot = {
	head_sha: string | null;
	facts: PrFacts;
	revision:
		| 'ready'
		| 'checking'
		| 'paused'
		| 'conflict'
		| 'failed'
		| 'refused'
		| 'verified'
		| 'blocked'
		| null;
};

/** I-484: live refused the change's checks; the card says why. */
export const REFUSED = 'live refused it: see the reason on the card';

// GitHub can surface a blocker, but only Live can verify a revision. I-486: a conflict is live's,
// found against the verified base. GitHub's conflict with main (facts.conflict) is no reason: after
// a squash into main it reports one for a branch whose content merges cleanly.
export function prStatus(facts: PrFacts | undefined, revision: PrSnapshot['revision'] = null) {
	const failed = (reason: string) => ({ state: 'failed' as const, reason });
	const pending = (reason: string) => ({ state: 'pending' as const, reason });
	if (!facts) return pending('PR state not read');
	if (revision === 'failed' || revision === 'paused')
		return failed(`Live verification ${revision}`);
	if (revision === 'conflict') return failed('merge conflict');
	if (revision === 'refused') return failed(REFUSED);
	if (facts.changes_requested) return failed('review changes requested');
	const names = (state: PrCheck['state']) =>
		facts.checks
			.filter((c) => c.state === state)
			.map((c) => c.name)
			.join(', ');
	const red = names('failed');
	if (red) return failed('checks failed: ' + red);
	if (facts.draft) return pending('draft PR');
	const running = names('running');
	if (running) return pending('checks running: ' + running);
	if (facts.base !== 'main') return pending('waits for a PR into main');
	if (revision === 'blocked') return pending('waits for dependencies or a decision');
	if (revision === 'verified') return { state: 'verified' as const, reason: 'verified by Live' };
	if (revision === 'ready' || revision === 'checking')
		return pending(`Live verification: ${revision}`);
	return pending('waits for its builder to say READY');
}

export function waitingReason(facts: PrFacts | undefined, decision: string | null | undefined) {
	return decision ? "waits for a person's decision" : prStatus(facts).reason;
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
