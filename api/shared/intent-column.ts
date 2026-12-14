// Live phase takes precedence over stored state everywhere a board column is counted.
export const INTENT_COLUMN_LABEL = {
	idea: 'Ideas',
	working: 'Building',
	merged: 'Verifying',
	proposal: 'Proposal',
	shipping: 'Shipping',
	live: 'Live'
} as const;
type IntentColumn = keyof typeof INTENT_COLUMN_LABEL;

export function intentColumn(
	i: { state: IntentColumn | 'defined' | 'archived'; phase?: string | null },
	claimed: boolean
): IntentColumn | 'archived' {
	if (i.phase === 'live') return 'live';
	if (i.phase === 'ready to sign') return 'proposal';
	if (i.phase === 'deploying') return 'shipping';
	if (i.phase === 'verifying') return 'merged';
	if (i.phase === 'building' || i.phase === 'needs reconciliation') return 'working';
	if (i.state === 'idea') return claimed ? 'working' : 'idea';
	return i.state === 'archived' || i.state === 'live' ? i.state : 'working';
}
