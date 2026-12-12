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
	merged: 'Integrated into main; on next while next checks it.',
	proposal: 'On next and every check passed: waiting for your passkey signature.',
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

export function activity(state: State, claimed: boolean) {
	if (state === 'shipping') return 'Signed · deploying';
	if (state === 'idea' && claimed) return 'Defining';
	return state === 'defined' ? 'Defined' : null;
}
