// I-462: where a finished intent stands between READY and its submission, from the facts live
// records (api/ops/reviews.ts). Pure, so the card, the intent page and the answers say the same.
import { ASKING, LEASE_MS, WAITING } from './task';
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

/** A step that was handed to an agent: when, and how its start and its session stand. */
export type Handover = {
	how: 'start' | 'tell';
	at: string;
	error: string | null;
	sent_at: string | null;
	asked_at: string | null;
	/** The claim now belongs to the session that has it. */
	held: boolean;
	claimed_at: string | null;
	expires_at: string | null;
	/** The session's last record on this intent. */
	heard: string | null;
};

/** What live knows of an intent's newest READY. Older ones, and every verdict on them, are void. */
export type ReviewFacts = {
	intent_id: string;
	intent: string;
	/** The record that says READY, and the exact commit it names. */
	ready: string;
	head: string;
	round: number;
	ready_at: string;
	/** The session that said READY has ended, or a person said it: no letter reaches anyone. */
	ended: boolean;
	verdict: { id: string; result: 'ready' | 'findings'; at: string } | null;
	/** The newest reviewer live started for this READY, or will. */
	reviewer: {
		error: string | null;
		sent_at: string | null;
		asked_at: string | null;
		at: string;
	} | null;
	/** To whom this READY went back, the newest. */
	back: Handover | null;
	/** The newest decision on who works on it. go and stop answer live's own question. */
	decided: { how: 'given' | 'taken' | 'go' | 'stop'; to: string | null; at: string } | null;
	/** A person's no that no person has undone since. */
	hold: { how: 'taken' | 'stop'; at: string } | null;
	/** What happened since this READY. */
	marks: {
		/** Somebody took it back: its approval is void for good. */
		voided: boolean;
		/** A person answered the question about the rounds: the count starts again. */
		reopened: boolean;
		/** This READY is the one that was submitted, not an older one of the same commit. */
		submitted: boolean;
	};
	question: string | null;
	todos: number;
	gates: boolean;
	/** Someone holds the claim until then. */
	claimed_until: string | null;
	/** The brake on cloud worker starts is on. */
	brake: boolean;
	/** What live's last submission of this commit was refused for. */
	refused: string | null;
	/** What GitHub last reported of the open pull request. Null: live knows of none. */
	pr: {
		head: string | null;
		base: string | null;
		draft: boolean;
		changes_requested: boolean;
		queued: boolean;
	} | null;
};

/** What the same card knows of the submission and of the intents it needs first. */
export type Beside = {
	phase?: string | null;
	revision_head?: string | null;
	revision_state?: string | null;
	waits?: Parameters<typeof waitText>[0] | null;
};

export type ReviewStep = 'review' | 'changes' | 'approved' | 'submitted';
/** What happens next with a finished intent, and who does it. */
export type Next = {
	step: ReviewStep;
	/** What live does now. Without it live waits for whoever `on` names. */
	act?: 'review' | 'repair' | 'tell' | 'ask' | 'submit';
	on: 'live' | 'agent' | 'person' | 'others';
	/** The person's one step is to give it to a cloud worker: the board offers the tap. */
	tap?: true;
	/** A few words for the card. Empty: the phase on the card says it. */
	word: string;
	says: string;
	since: string;
	tone: 'good' | 'busy' | 'bad';
};

/** A started reviewer without a verdict for this long is silent. */
export const REVIEW_MS = 60 * 60_000;
/** A session that has not called for this long after findings is silent. */
const SILENT_MS = 15 * 60_000;
/** An ask still open after this long lost its answer. */
const ASKING_MS = 2 * 60_000;

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Number.NEGATIVE_INFINITY);

type Start = 'waiting' | 'asking' | 'started' | 'lost' | 'refused' | 'taken';
function startState(s: Pick<Handover, 'error' | 'sent_at' | 'asked_at'>, now: number): Start {
	if (s.error === WAITING) return 'waiting';
	if (s.error?.startsWith('refused')) return 'refused';
	if (s.error?.startsWith('withdrawn')) return 'taken';
	if (s.error === ASKING && now - ms(s.asked_at) < ASKING_MS) return 'asking';
	return s.error || !s.sent_at ? 'lost' : 'started';
}

type Work = Start | 'working' | 'told' | 'stopped' | 'silent';
/** What became of a repair that was handed over. */
function workState(b: Handover, now: number): Work {
	const start = startState(b, now);
	if (b.how === 'start' && start !== 'started') return b.held ? 'working' : start;
	if (start === 'taken') return start;
	// A session calls as long as its claim runs, so the end of the claim says when it last did.
	if (b.held) return now - ms(b.expires_at) > SILENT_MS - LEASE_MS ? 'silent' : 'working';
	if (ms(b.claimed_at) >= ms(b.at)) return 'stopped';
	const heard = Math.max(ms(b.at), ms(b.sent_at), ms(b.heard));
	return now - heard > SILENT_MS ? 'silent' : b.how === 'tell' ? 'told' : 'started';
}

/** Why GitHub's side keeps the commit out, short and in words. Null: the pull request is in order. */
function prTrouble({ pr, head }: ReviewFacts, signed: boolean): [string, string] | null {
	if (!pr) return ['PR closed', 'its pull request is not open'];
	// What was signed is the exact commit. A branch that moved on since holds it up no more.
	if (pr.head && pr.head !== head && !signed)
		return ['Branch moved', 'the branch moved after READY'];
	if (pr.changes_requested)
		return ['GitHub: changes', 'someone asked for changes on its pull request'];
	if (pr.draft) return ['PR is a draft', 'its pull request is a draft again'];
	if (pr.base !== 'main') return ['Wrong PR base', 'its pull request does not go into main'];
	return pr.queued ? ['In GitHub queue', 'its pull request sits in a merge queue on GitHub'] : null;
}

type Begun = 'waiting' | 'asking' | 'started';
const STARTS: Record<Begun, string> = {
	waiting: 'waits for a free start',
	asking: 'is being started',
	started: 'has started'
};
/** Why a start came to nothing, as the end of a sentence about a worker. */
type Gone = 'lost' | 'refused' | 'taken' | 'stopped' | 'silent';
const GONE: Record<Gone, string> = {
	lost: 'may or may not have started: the answer was lost',
	refused: 'could not be started',
	taken: 'was taken back',
	stopped: 'stopped without a new READY',
	silent: 'is silent'
};
const CLOUD_WORKER = 'cloud-worker';
const TO_WORKER = 'give it to a cloud worker to go on';
const BRAKED = 'cloud worker starts are stopped, release them on the board';

/** The facts as every rule below reads them. */
function read(r: ReviewFacts, i: Beside, now: number) {
	const submitted = i.revision_head === r.head ? (i.revision_state ?? null) : null;
	const red = submitted === 'failed' || submitted === 'conflict' || submitted === 'paused';
	const findings = r.verdict?.result === 'findings';
	const inside = !!submitted && !red && r.marks.submitted && !r.marks.voided;
	const sentBack = red || findings || r.marks.voided;
	const step: ReviewStep = inside
		? 'submitted'
		: sentBack
			? 'changes'
			: r.verdict
				? 'approved'
				: 'review';
	const trouble = prTrouble(r, i.phase === 'deploying');
	const began = r.verdict?.at ?? r.ready_at;
	const say = (n: Omit<Next, 'step' | 'since'> & { since?: string | null }): Next => ({
		...n,
		step,
		since: n.since ?? began
	});
	return {
		...{ r, i, now, inside, sentBack, trouble, say },
		round: `round ${roundText(r)}`,
		why: findings
			? 'changes asked'
			: red
				? 'checks failed'
				: r.marks.voided
					? 'its approval is void'
					: (trouble?.[1] ?? 'not finished'),
		/** A person gave it to an agent and nothing followed yet. */
		given:
			(r.decided?.how === 'given' || (r.decided?.how === 'go' && r.decided.to === CLOUD_WORKER)) &&
			ms(r.decided.at) >
				Math.max(ms(r.ready_at), ms(r.verdict?.at), ms(r.reviewer?.at), ms(r.back?.at)),
		person: (word: string, says: string, since?: string | null): Next =>
			say({ on: 'person', word, says, since, tone: 'bad' }),
		/** The one step a person has when nobody is on it any more. */
		tap: (word: string, says: string, since?: string | null): Next =>
			say({ on: 'person', word, says: `${says}: ${TO_WORKER}`, since, tone: 'bad', tap: true }),
		/** A new builder, or the question to a person once the rounds are used up. */
		repair: (says: string): Next =>
			roundsUsed(r) >= ROUNDS
				? say({
						act: 'ask',
						on: 'live',
						word: 'Asks you',
						says: `${says}: live asks you how it goes on`,
						tone: 'busy'
					})
				: say({
						act: 'repair',
						on: 'live',
						word: `Repair ${roundText(r)}`,
						says: `${says}: a cloud worker is asked to go on with it`,
						tone: 'busy'
					})
	};
}
type Read = ReturnType<typeof read>;

/** A person's word comes before everything that is not live yet. */
function heldByPerson({ r, i, inside, trouble, say, person, tap }: Read): Next | null {
	const through = say({ on: 'live', word: '', says: 'submitted', tone: 'good' });
	if (i.phase === 'live') return through;
	if (r.hold?.how === 'stop') return tap('Stopped', 'a person stopped it', r.hold.at);
	if (r.hold) return tap('Taken back', 'a person took it back', r.hold.at);
	if (!inside)
		return r.question
			? person('Waits for your answer', 'waits for your answer to its question')
			: null;
	if (r.question && !trouble)
		return person('Asks you', 'submitted. It asks you, and the release does not wait for it');
	return trouble
		? person(
				trouble[0],
				`${trouble[1]}. It is not signed or installed until that is put right on GitHub`
			)
		: through;
}

/** Someone was already asked to mend it. What they do comes before why. */
function beingRepaired({ r, now, given, why, round, say, person, tap }: Read): Next | null {
	if (!r.back || given) return null;
	const work = workState(r.back, now);
	const since = r.back.at;
	const who = r.back.how === 'start' ? 'a cloud worker' : 'its builder';
	const of = `${why} · ${round}`;
	if (work === 'waiting' && r.brake) return person('Starts stopped', `${of}: ${BRAKED}`, since);
	if (work in GONE) return tap('Nobody repairs', `${of}, ${who} ${GONE[work as Gone]}`, since);
	const does =
		work === 'working'
			? 'repairs it'
			: work === 'told'
				? 'has the findings'
				: STARTS[work as Begun];
	return say({
		on: work === 'waiting' ? 'others' : 'agent',
		word: `${work === 'waiting' ? 'Repair waits' : 'Repair'} ${roundText(r)}`,
		says: `${of}: ${who} ${does}`,
		since,
		tone: 'busy'
	});
}

/** Findings or red checks that nobody has yet. */
function sentBack({ r, sentBack, given, why, round, say, repair, tap }: Read): Next | null {
	if (!sentBack) return null;
	const of = `${why} · ${round}`;
	if (given || roundsUsed(r) >= ROUNDS) return repair(of);
	// Taken back by an agent: nobody is meant to go on with it until a person gives it on.
	if (r.decided?.how === 'taken') return tap('Taken back', of, r.decided.at);
	if (!r.ended) {
		const word = `Repair ${roundText(r)}`;
		return say({ act: 'tell', on: 'live', word, says: `${of}: its builder is told`, tone: 'busy' });
	}
	// A delegation covers its repairs. A note for "any Claude session" starts nobody.
	return r.decided && r.decided.to !== 'claude' ? repair(of) : tap('Nobody repairs', of);
}

/** Nothing live can do: whoever works on it says READY again, or a person hands it on. */
function unfinished({ r, now, given, say, repair, tap }: Read, word: string, says: string): Next {
	if (given) return repair(says);
	return ms(r.claimed_until) > now
		? say({
				on: 'agent',
				word,
				says: `${says}: whoever works on it says READY again`,
				tone: 'busy'
			})
		: tap(word, says);
}

function reviewing({ r, now, given, round, say, person, tap }: Read): Next | null {
	if (r.verdict) return null;
	const of = `in review · ${round}`;
	const word = `Review ${roundText(r)}`;
	if (!r.reviewer || given)
		return say({
			act: 'review',
			on: 'live',
			word,
			says: `${of}: a reviewer is asked for`,
			tone: 'busy'
		});
	const { sent_at, asked_at, at } = r.reviewer;
	const since = sent_at ?? asked_at ?? at;
	const state = startState(r.reviewer, now);
	if (state === 'waiting' && r.brake) return person('Starts stopped', `${of}: ${BRAKED}`, since);
	const silent = state === 'started' && now - ms(sent_at) > REVIEW_MS;
	if (silent || state in GONE)
		return tap(
			'No reviewer',
			`${of}, the reviewer ${GONE[silent ? 'silent' : (state as Gone)]}`,
			since
		);
	return say({
		on: state === 'waiting' ? 'others' : 'agent',
		word: state === 'waiting' ? `Review waits ${roundText(r)}` : word,
		says: `${of}: ${state === 'started' ? 'a cloud worker reviews it' : `the reviewer ${STARTS[state as Begun]}`}`,
		since,
		tone: 'busy'
	});
}

function approved(facts: Read): Next {
	const { r, i, say, person } = facts;
	if (r.gates)
		return person(
			'Waits for your signature on the checks',
			'approved, waits for your signature on the checks'
		);
	if (r.todos)
		return unfinished(
			facts,
			r.todos === 1 ? '1 open todo' : `${r.todos} open todos`,
			'approved, but not all its todos are done'
		);
	if (i.waits?.length)
		return say({
			on: 'others',
			word: `Waits for ${i.waits[0]!.name}`,
			says: `approved, waits for ${waitText(i.waits)}`,
			tone: 'busy'
		});
	const submit = { act: 'submit', on: 'live' } as const;
	return r.refused
		? say({
				...submit,
				word: 'Not submitted',
				says: `approved, but live could not submit it: ${r.refused}`,
				tone: 'bad'
			})
		: say({ ...submit, word: 'Submitting', says: 'approved, live submits it', tone: 'good' });
}

/**
 * The one place that decides what happens next with a finished intent. Live takes the step it names
 * (api/ops/self-drive.ts) and the card, the page and the answers say it, so they cannot disagree.
 * Every answer is a step of live, work that runs, or one named step of a person.
 */
export function nextStep(r: ReviewFacts, i: Beside = {}, now = Date.now()): Next {
	const facts = read(r, i, now);
	return (
		heldByPerson(facts) ??
		beingRepaired(facts) ??
		sentBack(facts) ??
		(facts.trouble && unfinished(facts, ...facts.trouble)) ??
		reviewing(facts) ??
		approved(facts)
	);
}

/** Which of the rounds one decision covers. */
export const roundText = (r: Pick<ReviewFacts, 'round'>) => `${r.round} of ${ROUNDS}`;

/** The rounds used since a person last answered the question about them. Nothing else resets them. */
export const roundsUsed = (r: Pick<ReviewFacts, 'round' | 'marks'>) =>
	r.marks.reopened ? 0 : r.round;
