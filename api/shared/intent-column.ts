// Live phase takes precedence over stored state everywhere a board column is counted.
export const INTENT_COLUMN_LABEL = {
	idea: 'Ideas',
	working: 'Building',
	merged: 'Verifying',
	proposal: 'Ready to sign',
	live: 'Live'
} as const;
type IntentColumn = keyof typeof INTENT_COLUMN_LABEL;

export function intentColumn(
	i: { state: IntentColumn | 'defined' | 'shipping' | 'archived'; phase?: string | null },
	claimed: boolean
): IntentColumn | 'archived' {
	if (i.phase === 'live') return 'live';
	if (i.phase === 'ready to sign') return 'proposal';
	if (i.phase === 'verifying' || i.phase === 'deploying') return 'merged';
	if (i.phase === 'building' || i.phase === 'needs reconciliation') return 'working';
	if (i.state === 'idea') return claimed ? 'working' : 'idea';
	if (i.state === 'defined') return 'working';
	if (i.state === 'shipping') return 'merged';
	return i.state;
}
