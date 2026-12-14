// I-462: what a card says is happening now and since when, from the facts live pushes. Only the board
// reads this, so it is loaded with the board and not with the first page.
import {
	approvedWait,
	type Beside,
	type ReviewFacts,
	type ReviewStep,
	reviewerState,
	reviewSince,
	reviewStep,
	reviewText,
	roundText
} from '../../api/shared';
import { ago } from './format';
import {
	badge,
	type Revision,
	type State,
	type Status,
	type StatusIcon,
	statusOf,
	type Tone
} from './stages';

/** The record that began the phase a card is in. */
const phaseSince = (i: Revision) =>
	i.phase === 'deploying' || i.phase === 'ready to sign'
		? i.released_at
		: i.phase === 'verifying' || i.phase === 'building'
			? (i.verified_at ?? i.submitted_at)
			: null;

type Card = Revision & {
	state: State;
	state_since: string;
	pr_number: number | null;
	delegate_to?: string | null;
};
/**
 * The status on a card, with since when it lasts. A card in Building that nobody works on and that
 * has no pull request says so: there is nothing else on it that could say what happens next.
 */
export function cardStatus(i: Card, claimed: boolean, now: number, given = false): Status | null {
	const status = statusOf(i, claimed);
	const since = phaseSince(i);
	if (status && since && i.phase !== 'live')
		return { ...status, text: `${status.text} ${ago(since, now)}` };
	if (
		i.phase ||
		i.reviewing ||
		i.state === 'idea' ||
		claimed ||
		given ||
		i.delegate_to ||
		i.pr_number
	)
		return status;
	return badge(
		'nobody works on it: claim it or give it to an agent',
		`Waits for a builder ${ago(i.state_since, now)}`,
		'tray',
		'quiet'
	);
}

/** The short form of each step of a review (api/shared/review.ts). */
const REVIEW_BADGE: Record<ReviewStep, [text: string, icon: StatusIcon, tone: Tone]> = {
	checking: ['Waits for your answer', 'question', 'busy'],
	review: ['Review', 'reviewing', 'busy'],
	changes: ['Changes asked', 'note', 'bad'],
	approved: ['Submitting', 'check', 'good'],
	moved: ['Branch moved', 'commit', 'bad'],
	submitted: ['Submitted', 'check', 'good']
};
const NO_REVIEWER = ['none', 'lost', 'refused', 'silent'];

/** Where a finished intent stands, its round and since when. Submitted, the phase says it. */
export function reviewBadge(r: ReviewFacts, i: Beside, now: number): Status | null {
	const step = reviewStep(r, i);
	if (step === 'submitted') return null;
	const [text, icon, tone] = REVIEW_BADGE[step];
	const waits = step === 'approved' ? approvedWait(r, i) : null;
	const alone = step === 'review' && NO_REVIEWER.includes(reviewerState(r.reviewer, now));
	const round = step === 'review' || step === 'changes' ? ` ${roundText(r)}` : '';
	const word = waits ?? (alone ? 'Needs a reviewer' : text) + round;
	return badge(
		reviewText(r, i, now),
		`${word} · ${ago(reviewSince(r, i), now)}`,
		waits ? 'tray' : icon,
		alone ? 'bad' : waits ? 'busy' : tone
	);
}
