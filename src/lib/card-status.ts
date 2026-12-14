// I-462: what a card says is happening now and since when, from the facts live pushes. Only the board
// reads this, so it is loaded with the board and not with the first page.
import { type Beside, nextStep, type ReviewFacts, type ReviewStep } from '../../api/shared';
import { ago } from './format';
import { badge, type Revision, type State, type Status, type StatusIcon, statusOf } from './stages';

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
		(i.state !== 'defined' && i.state !== 'working') ||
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

const STEP_ICON: Record<ReviewStep, StatusIcon> = {
	review: 'reviewing',
	changes: 'note',
	approved: 'check',
	submitted: 'stop'
};

/** What happens next with a finished intent and since when. Null: its phase says it. */
export function reviewBadge(r: ReviewFacts, i: Beside, now: number): Status | null {
	const { word, says, since, step, tone, on } = nextStep(r, i, now);
	if (!word) return null;
	const icon = on === 'others' ? 'tray' : STEP_ICON[step];
	return badge(says, `${word} · ${ago(since, now)}`, icon, tone);
}
