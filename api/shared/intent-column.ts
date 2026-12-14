// Live phase takes precedence over stored state everywhere a board column is counted.
export const INTENT_COLUMN_LABEL = {
	idea: 'Ideas',
	working: 'Building',
	reviewing: 'Reviewing',
	merged: 'Verifying',
	proposal: 'Proposal',
	shipping: 'Shipping',
	live: 'Live'
} as const;
type IntentColumn = keyof typeof INTENT_COLUMN_LABEL;

/**
 * I-462: a card only moves right. Live accepting READY brings it to Reviewing, where it stays while
 * findings are repaired, and the approval to Verifying, where it stays even when a check fails.
 */
export function intentColumn(
	i: {
		state: Exclude<IntentColumn, 'reviewing'> | 'defined' | 'archived';
		phase?: string | null;
		revision_state?: string | null;
		/** ready: live accepted READY. approved: its review said yes. */
		reviewing?: string | null;
		/** A branch, a pull request or work on the trace: never an idea again. */
		worked?: boolean | null;
	},
	claimed: boolean
): IntentColumn | 'archived' {
	if (i.phase === 'live') return 'live';
	if (i.phase === 'ready to sign') return 'proposal';
	if (i.phase === 'deploying') return 'shipping';
	if (i.phase === 'verifying') return 'merged';
	if (i.phase === 'building' && (i.reviewing || i.revision_state === 'ready')) return 'merged';
	if (i.phase === 'building' || i.phase === 'needs reconciliation') return 'working';
	if (i.state === 'archived' || i.state === 'live') return i.state;
	if (i.reviewing) return i.reviewing === 'approved' ? 'merged' : 'reviewing';
	if (i.state === 'idea') return claimed || i.worked ? 'working' : 'idea';
	return 'working';
}
