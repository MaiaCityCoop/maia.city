import {
	INTENT_COLUMN_LABEL as COLUMN_LABEL,
	type PrFacts,
	silentSince,
	type TaskFacts,
	taskState,
	taskText,
	WAITING,
	waitText
} from '../../api/shared';
import { ago, localTime, short } from './format';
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
	reviewing: 'Finished by its builder. Another agent reviews it, findings are repaired here.',
	merged: 'Being checked, then installed and tested on next.',
	proposal: STATE_HINT.proposal,
	shipping: 'Signed. Live is installing and confirming it.',
	live: STATE_HINT.live
};

export type Revision = {
	/** ready: live accepted READY. approved: its review said yes (I-462). */
	reviewing?: string | null;
	/** A branch, a pull request or work on its trace. */
	worked?: boolean | null;
	/** When it was submitted, verified, and stood on next or was signed: since when its phase lasts. */
	submitted_at?: string | null;
	verified_at?: string | null;
	released_at?: string | null;
	phase?: string | null;
	revision_state?: string | null;
	/** Why live refused it (I-484). */
	revision_reason?: string | null;
	revision_head?: string | null;
	head_sha?: string | null;
	verified_snapshot?: string | null;
};

/** The exact snapshot or revision behind a card. */
const revisionOf = (i: Revision) =>
	i.verified_snapshot
		? `Snapshot S-${i.verified_snapshot}`
		: i.revision_head
			? `Revision ${short(i.revision_head)}`
			: undefined;

export type Tone = 'quiet' | 'good' | 'busy' | 'bad';
type Worker = { agent: string | null; actor: string; expires_at: string };
/** The first word of who holds a claim: "Claude" for "Claude Code (maia)". */
export const workerName = (c: Worker) => (c.agent ?? c.actor).split(/[\s(]/)[0];
export const delegateName = (to: string) => (to === 'claude' ? 'Claude' : to);

/** A card's tooltip: in full what its badges shorten, its worker and everything it waits for. */
export const cardDetail = (
	i: Revision & { delegate_to?: string | null; waits?: Parameters<typeof waitText>[0] | null },
	facts: (string | null | undefined)[],
	claim?: Worker
) =>
	[
		revisionOf(i),
		...facts,
		claim && `${claim.agent ?? claim.actor}, lease until ${localTime(claim.expires_at)}`,
		!claim && i.delegate_to && `delegated to ${delegateName(i.delegate_to)}`,
		i.waits?.length && `waits for ${waitText(i.waits)}`
	]
		.filter(Boolean)
		.join(' · ');

export type StatusIcon =
	| 'bolt'
	| 'branch'
	| 'check'
	| 'commit'
	| 'defined'
	| 'delegated'
	| 'live'
	| 'note'
	| 'pr'
	| 'proposal'
	| 'question'
	| 'reviewing'
	| 'shipping'
	| 'stop'
	| 'tray'
	| 'working'
	| 'x';
/** A badge on a card: an icon and a word. The label says it in full, for the tooltip and a reader. */
export type Status = { label: string; text: string; icon: StatusIcon; tone: Tone };
export const badge = (label: string, text: string, icon: StatusIcon, tone: Tone): Status => ({
	label,
	text,
	icon,
	tone
});

/** Where an intent stands: its phase on live first, then its stored state. */
export function statusOf(i: Revision & { state: State }, claimed: boolean): Status | null {
	const lost = badge('Needs reconciliation', 'Reconcile', 'stop', 'bad');
	if (i.phase === 'live') return badge('Live', 'Live', 'live', 'good');
	if (i.phase === 'needs reconciliation') return lost;
	if (i.phase === 'deploying') return badge('Signed · deploying', 'Deploying', 'shipping', 'busy');
	if (i.phase === 'ready to sign')
		return badge(COLUMN_LABEL.proposal, 'Ready to sign', 'proposal', 'busy');
	if (i.phase === 'verifying')
		return i.verified_snapshot
			? badge('Verified · awaiting staging', 'Verified', 'check', 'good')
			: badge('Verifying', 'Verifying', 'working', 'busy');
	if (i.phase === 'building') {
		// A repaired commit in review says more than the one that failed before it.
		if (i.reviewing && i.revision_state !== 'ready') return null;
		if (i.revision_state === 'ready')
			return badge('Queued for verification', 'Queued', 'tray', 'quiet');
		if (i.head_sha && i.revision_head && i.head_sha !== i.revision_head)
			return badge('Needs review · PR head differs', 'Review', 'commit', 'busy');
		if (i.revision_state === 'conflict')
			return badge(
				i.head_sha && i.revision_head
					? 'Merge conflict'
					: 'Last submission conflicted · PR head unavailable',
				'Conflict',
				'branch',
				'bad'
			);
		// I-484: a rule kept it out, not a merge: the label names the rule.
		if (i.revision_state === 'refused')
			return badge(`Refused: ${i.revision_reason ?? 'no reason recorded'}`, 'Refused', 'x', 'bad');
		if (i.revision_state === 'failed') return badge('Verification failed', 'Failed', 'x', 'bad');
		if (i.revision_state === 'paused')
			return badge('Verification paused', 'Paused', 'stop', 'busy');
		return badge(COLUMN_LABEL.working, COLUMN_LABEL.working, 'working', 'quiet');
	}
	if (i.state === 'merged' || i.state === 'proposal' || i.state === 'shipping') return lost;
	if (i.state === 'idea' && claimed) return badge('Defining', 'Defining', 'defined', 'quiet');
	return i.state === 'defined' ? badge('Defined', 'Defined', 'defined', 'quiet') : null;
}

export const activity = (i: Revision & { state: State }, claimed: boolean) =>
	statusOf(i, claimed)?.label ?? null;

/** The short form of each reason prStatus (api/shared) gives, by how the reason starts. */
const PR_BADGE: [reason: string, text: string, icon: StatusIcon, tone: Tone][] = [
	['PR state not read', 'Not read', 'pr', 'quiet'],
	['merge conflict', 'Conflict', 'branch', 'bad'],
	['review changes requested', 'Changes', 'note', 'bad'],
	['checks failed', 'Failed', 'x', 'bad'],
	['draft PR', 'Draft', 'pr', 'quiet'],
	['checks running', 'Running', 'working', 'busy'],
	['waits for a PR into main', 'Not on main', 'branch', 'busy'],
	['waits for its builder to say READY', 'Waits for READY', 'tray', 'quiet']
];

/** Failed checks by name where one fits on a card ("lint +1"), else their count. */
function failedText(names: string[]) {
	const name = names.find((n) => n.length <= 12);
	if (!name) return `Failed ${names.length}`;
	return names.length > 1 ? `${name} +${names.length - 1}` : name;
}

/** An open PR's reason as a badge; it names a failed check and counts the running ones. */
export function prBadge(reason: string, facts: PrFacts | undefined, now?: number): Status {
	const [start, text, icon, tone] = PR_BADGE.find(([r]) => reason.startsWith(r)) ?? [
		'',
		'Waiting',
		'pr',
		'quiet'
	];
	const names = (state: string) =>
		(facts?.checks ?? []).filter((c) => c.state === state).map((c) => c.name);
	const full =
		start === 'checks failed'
			? failedText(names('failed'))
			: start === 'checks running'
				? `${text} ${names('running').length}`
				: text;
	// Since its newest commit, the last thing its builder did.
	const since = now && facts?.pushed_at ? ` ${ago(facts.pushed_at, now)}` : '';
	return badge(reason, full + since, icon, tone);
}

/**
 * The agent a card's intent was given to, as a badge: its state, or its silence, in a word. Nothing
 * when someone else holds the claim now: the card names them instead.
 */
export function taskBadge(t: TaskFacts, now: number, claimed = false): Status | null {
	if (claimed && !t.held) return null;
	const says = taskText(t, now, localTime);
	if (!says) return null;
	const label = t.asked_by ? `${says} · asked by ${t.asked_by}` : says;
	const silent = silentSince(t, now);
	if (silent) return badge(label, `Silent ${ago(silent, now)}`, 'stop', 'bad');
	const state = taskState(t, now);
	if (state === 'working')
		return badge(label, `Agent works ${ago(t.claimed_at ?? t.created_at, now)}`, 'bolt', 'busy');
	if (state === 'input-required') return badge(label, 'Agent asks', 'question', 'busy');
	// Once live accepted READY, the review says where it stands.
	if (state === 'completed') return badge(label, t.ready ? 'READY' : 'Agent done', 'check', 'good');
	if (state === 'failed') return badge(label, t.error ? 'Not started' : 'Stopped', 'x', 'bad');
	if (state === 'unknown') return badge(label, 'Started?', 'stop', 'bad');
	if (t.error === WAITING) return badge(label, `Queued ${ago(t.created_at, now)}`, 'tray', 'quiet');
	const since = ago(t.sent_at ?? t.created_at, now);
	return badge(label, `${t.kind === 'tell' ? 'Told' : 'Started'} ${since}`, 'delegated', 'quiet');
}

/**
 * I-478: a card that asks a person stands first in its column, the newest question on top; the rest
 * keep the board's order. What waits for a person is said once, on its card.
 */
export const askingFirst = <T extends { needs_decision?: string | null; updated_at: string }>(
	cards: readonly T[]
): T[] => {
	const asking = cards
		.filter((c) => c.needs_decision)
		.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
	return [...asking, ...cards.filter((c) => !c.needs_decision)];
};
