/**
 * The board's word for each state, in the lifecycle's order. The lifecycle itself (the states, their
 * sets and moves) is declared once in api/intent-lifecycle.ts (I-294), which the UI may not import
 * (G-183); gates/intent-lifecycle.test.ts holds these keys to it.
 */
export const STATE_LABEL = {
	idea: 'Idea',
	defined: 'Define',
	working: 'Working',
	merged: 'Merged',
	proposal: 'Proposal',
	shipping: 'Shipping',
	live: 'Live',
	archived: 'Archived'
} as const satisfies Record<string, string>;
export type State = keyof typeof STATE_LABEL;

/** The board's stages: every state but archived, in order. */
export const STATES = (Object.keys(STATE_LABEL) as State[]).filter(
	(s): s is Exclude<State, 'archived'> => s !== 'archived'
);

/** What each stage means, in a line. */
export const STATE_HINT: Record<State, string> = {
	idea: 'Captured, not yet defined.',
	defined: 'Being defined by the agent that claimed it, or defined and waiting for one.',
	working: 'Being built, on its own branch; every intent with an open PR.',
	merged: 'Live is verifying the submitted revision.',
	proposal: 'The verified release passed staging and awaits your passkey signature.',
	shipping: 'Signed; the release to live is running.',
	live: 'Released to everyone.',
	archived: 'Dropped, kept for the record.'
};

export const COLUMN_LABEL = {
	idea: 'Ideas',
	working: 'Building',
	merged: 'Verifying',
	proposal: 'Ready to sign',
	live: 'Live'
} as const;
export type Column = keyof typeof COLUMN_LABEL;
export const COLUMNS = Object.keys(COLUMN_LABEL) as Column[];
export const COLUMN_HINT: Record<Column, string> = {
	idea: 'Unclaimed ideas, including delegated work.',
	working: 'Being defined or built.',
	merged: 'Checking changes or confirming a signed deployment.',
	proposal: STATE_HINT.proposal,
	live: STATE_HINT.live
};

export function columnOf(
	i: { state: State; phase?: string | null },
	claimed: boolean
): Column | 'archived' {
	if (i.phase === 'live') return 'live';
	if (i.phase === 'ready to sign') return 'proposal';
	if (i.phase === 'verifying' || i.phase === 'deploying') return 'merged';
	if (i.phase === 'building') return 'working';
	if (i.state === 'idea') return claimed ? 'working' : 'idea';
	if (i.state === 'defined') return 'working';
	if (i.state === 'shipping') return 'merged';
	return i.state;
}

export type Revision = {
	phase?: string | null;
	revision_state?: string | null;
	revision_head?: string | null;
	head_sha?: string | null;
	verified_snapshot?: string | null;
};

export function activity(i: Revision & { state: State }, claimed: boolean) {
	if (i.phase === 'live') return 'Live';
	if (i.phase === 'deploying') return 'Signed · deploying';
	if (i.phase === 'ready to sign') return COLUMN_LABEL.proposal;
	if (i.phase === 'verifying')
		return i.verified_snapshot ? 'Verified · awaiting staging' : 'Verifying';
	if (i.phase === 'building') {
		if (i.revision_state === 'ready') return 'Queued for verification';
		if (i.head_sha && i.revision_head && i.head_sha !== i.revision_head)
			return 'Needs review · PR head differs';
		if (i.revision_state === 'conflict') return 'Merge conflict';
		if (i.revision_state === 'failed') return 'Verification failed';
		if (i.revision_state === 'paused') return 'Verification paused';
		return COLUMN_LABEL.working;
	}
	if (i.state === 'shipping') return 'Signed · deploying';
	if (i.state === 'idea' && claimed) return 'Defining';
	return i.state === 'defined' ? 'Defined' : null;
}
