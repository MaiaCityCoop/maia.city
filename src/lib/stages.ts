import { INTENT_COLUMN_LABEL as COLUMN_LABEL } from '../../api/shared';
export { intentColumn as columnOf } from '../../api/shared';
export { COLUMN_LABEL };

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
	archived: 'Closed work, kept as history.'
};

export type Column = keyof typeof COLUMN_LABEL;
export const COLUMNS = Object.keys(COLUMN_LABEL) as Column[];
export const COLUMN_HINT: Record<Column, string> = {
	idea: 'Unclaimed ideas, including delegated work.',
	working: 'Being defined or built.',
	merged: 'Being checked, then installed and tested on next.',
	proposal: STATE_HINT.proposal,
	shipping: 'Signed. Live is installing and confirming it.',
	live: STATE_HINT.live
};

export type Revision = {
	phase?: string | null;
	revision_state?: string | null;
	revision_head?: string | null;
	head_sha?: string | null;
	verified_snapshot?: string | null;
};

export function activity(i: Revision & { state: State }, claimed: boolean) {
	if (i.phase === 'live') return 'Live';
	if (i.phase === 'needs reconciliation') return 'Needs reconciliation';
	if (i.phase === 'deploying') return 'Signed · deploying';
	if (i.phase === 'ready to sign') return COLUMN_LABEL.proposal;
	if (i.phase === 'verifying')
		return i.verified_snapshot ? 'Verified · awaiting staging' : 'Verifying';
	if (i.phase === 'building') {
		if (i.revision_state === 'ready') return 'Queued for verification';
		if (i.head_sha && i.revision_head && i.head_sha !== i.revision_head)
			return 'Needs review · PR head differs';
		if (i.revision_state === 'conflict')
			return i.head_sha && i.revision_head
				? 'Merge conflict'
				: 'Last submission conflicted · PR head unavailable';
		if (i.revision_state === 'failed') return 'Verification failed';
		if (i.revision_state === 'paused') return 'Verification paused';
		return COLUMN_LABEL.working;
	}
	if (i.state === 'merged' || i.state === 'proposal' || i.state === 'shipping')
		return 'Needs reconciliation';
	if (i.state === 'idea' && claimed) return 'Defining';
	return i.state === 'defined' ? 'Defined' : null;
}
