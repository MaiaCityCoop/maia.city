// I-462: where a finished intent stands between READY and its submission, from the facts live
// records (api/ops/reviews.ts). Pure, so the card, the intent page and the answers say the same.
import { ASKING, WAITING } from './task';
import { waitText } from './waiting';

/**
 * What a builder answers with READY and a reviewer checks by trying. cloud/worker.md explains each;
 * a test holds the two lists together. A finding that comes up twice becomes a line here, or a check.
 */
export const QUESTIONS = {
	bypass:
		'Can each new guard be passed without a session, as a second session, as another agent, or after expiry or withdrawal?',
	broken: 'Was each new rule broken once on purpose, and which test failed for it?',
	lost: 'What happens on a lost answer, a timeout, two at once, and a retry?',
	locked: 'Can two rules block each other, so that nothing moves until someone steps in?',
	pinned: 'Which changed files does the delivery tool on main hold?',
	people: 'Which person loses information or gets locked out, and who can still act?',
	languages: 'Does everything a person reads work in German and English?'
} as const;
export type QuestionKey = keyof typeof QUESTIONS;

/** Reviews one delegation covers before a person is asked. */
export const ROUNDS = 3;

/** What live knows of an intent's newest READY. */
export type ReviewFacts = {
	intent_id: string;
	intent: string;
	/** The record that says READY, and the exact commit it names. */
	ready: string;
	head: string;
	round: number;
	ready_at: string;
	/** Whoever said READY: a session, or null for a person. */
	builder: string | null;
	verdict: { id: string; result: 'ready' | 'findings'; at: string; session: string | null } | null;
	/** The reviewer live started, or will. */
	reviewer: { error: string | null; sent_at: string | null; asked_at: string | null } | null;
	/** How it went back to its builder: start (a new one), tell (its session, and when it last called). */
	back: { how: 'start' | 'tell'; at: string; heard: string | null } | null;
	question: string | null;
	todos: number;
	gates: boolean;
	/** The head GitHub last reported for the open pull request. Null: live knows of none. */
	head_sha: string | null;
};

/** What can hold an approved commit outside (api/ops/delivery-time.ts, waitsForDelivery). */
export type DeliveryFacts = {
	/** A signed release is being installed. */
	installing: boolean;
	last_delivery: { seconds: number | null; limit: number | null } | null;
};
const tooSlow = ({ last_delivery: l }: DeliveryFacts) =>
	!!l?.limit && (l.seconds === null || l.seconds > l.limit);
export const deliveryHolds = (r: DeliveryFacts) => r.installing || tooSlow(r);

/** What the same card knows of the submission and of the intents it needs first. */
export type Beside = {
	revision_head?: string | null;
	revision_state?: string | null;
	waits?: Parameters<typeof waitText>[0] | null;
	lane?: DeliveryFacts | null;
};

export type ReviewStep = 'checking' | 'review' | 'changes' | 'approved' | 'submitted' | 'moved';

/** A started reviewer without a verdict for this long is silent: any other session may review. */
export const REVIEW_MS = 60 * 60_000;
/** A builder that has not called for this long after findings is shown as silent. */
const SILENT_MS = 15 * 60_000;
/** An ask still open after this long lost its answer. */
const ASKING_MS = 2 * 60_000;

export type ReviewerState =
	| 'none'
	| 'waiting'
	| 'asking'
	| 'started'
	| 'silent'
	| 'lost'
	| 'refused';
export function reviewerState(r: ReviewFacts['reviewer'], now = Date.now()): ReviewerState {
	if (!r) return 'none';
	if (r.error === WAITING) return 'waiting';
	if (r.error?.startsWith('refused')) return 'refused';
	if (r.error === ASKING && now - Date.parse(r.asked_at ?? '') < ASKING_MS) return 'asking';
	if (r.error || !r.sent_at) return 'lost';
	return now - Date.parse(r.sent_at) > REVIEW_MS ? 'silent' : 'started';
}

export function reviewStep(r: ReviewFacts, i: Beside = {}): ReviewStep {
	const submitted = i.revision_head === r.head;
	const failed = i.revision_state === 'failed' || i.revision_state === 'conflict';
	if ((submitted && failed) || r.verdict?.result === 'findings') return 'changes';
	if (submitted) return 'submitted';
	if (r.head_sha && r.head_sha !== r.head) return 'moved';
	if (r.verdict) return 'approved';
	return r.question ? 'checking' : 'review';
}

/** What an approved commit still waits for, in words. The same reasons keep live from submitting it. */
export function reviewWaits(r: ReviewFacts, i: Beside = {}): string[] {
	return [
		r.question && 'your answer',
		r.gates && 'your signature on the checks',
		i.waits?.length && waitText(i.waits),
		r.todos && `${r.todos} open ${r.todos === 1 ? 'todo' : 'todos'}`
	].filter((w): w is string => !!w);
}
/** Nothing of its own is open. Only the delivery can keep it outside now. */
const behind = ({ lane }: Beside) =>
	!lane
		? null
		: lane.installing
			? 'the release that is being installed'
			: tooSlow(lane)
				? 'the change that makes the delivery fast again'
				: null;

const ANYONE = 'any session that did not build it may review it';
const REVIEWER: Record<ReviewerState, string> = {
	none: `live starts no reviewer, ${ANYONE}`,
	waiting: 'waits for a free start',
	asking: 'a reviewer is being started',
	started: 'a cloud worker reviews it',
	silent: `the reviewer is silent, ${ANYONE}`,
	lost: `nobody knows whether the reviewer started, ${ANYONE}`,
	refused: `no reviewer could be started, ${ANYONE}`
};

/** The builder's session went quiet after findings: a person may hand the repair to a cloud worker. */
export const builderSilent = (r: ReviewFacts, now = Date.now()) =>
	r.back?.how === 'tell' &&
	now - Math.max(Date.parse(r.back.at), Date.parse(r.back.heard ?? r.back.at)) > SILENT_MS;

const BACK = { start: 'a cloud worker repairs it', tell: 'its builder has the findings' };

/** Since when the step lasts, from the record that began it. */
export function reviewSince(r: ReviewFacts, i: Beside = {}): string {
	const step = reviewStep(r, i);
	if (step === 'changes') return r.back?.at ?? r.verdict?.at ?? r.ready_at;
	if (step === 'approved') return r.verdict!.at;
	return (step === 'review' && (r.reviewer?.sent_at ?? r.reviewer?.asked_at)) || r.ready_at;
}

/** Which of the rounds one delegation covers. */
export const roundText = (r: ReviewFacts) => `${r.round} of ${ROUNDS}`;

/** One line for the card and the answer. */
export function reviewText(r: ReviewFacts, i: Beside = {}, now = Date.now()): string {
	const step = reviewStep(r, i);
	const round = `round ${roundText(r)}`;
	if (step === 'submitted') return 'submitted';
	if (step === 'moved')
		return 'the branch moved after READY: its builder says READY for the new commit';
	const waits = reviewWaits(r, i);
	if (step === 'changes') {
		const why = r.verdict?.result === 'findings' ? 'changes asked' : 'checks failed';
		const who = builderSilent(r, now)
			? 'its builder is silent'
			: r.question
				? 'waits for your answer'
				: r.back
					? BACK[r.back.how]
					: 'nobody repairs it';
		return `${why} · ${round}: ${who}`;
	}
	if (step === 'approved') {
		const outside = behind(i);
		const why = waits.length ? waits.join(', ') : outside;
		return `approved · ${round}${why ? `, waits for ${why}` : ', live submits it'}`;
	}
	if (step === 'checking') return `checking · waits for ${waits.join(', ')}`;
	return `in review · ${round}: ${REVIEWER[reviewerState(r.reviewer, now)]}`;
}

/** What an approved commit waits for, short enough for a card. Null: live submits it now. */
export function approvedWait(r: ReviewFacts, i: Beside = {}): string | null {
	const first =
		reviewWaits(r, i)[0] ?? (behind(i) && (i.lane?.installing ? 'the release' : 'the delivery'));
	return first ? `Waits for ${first}` : null;
}
