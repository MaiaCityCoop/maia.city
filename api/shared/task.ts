// I-459: the state of a delegated task, in A2A's words. Derived from what live already records (the
// outbox row, the claim, the question, the PR, the READY trace) and stored nowhere, so the board and
// intent.get cannot disagree.
export type TaskState =
	| 'submitted'
	| 'working'
	| 'input-required'
	| 'completed'
	| 'failed'
	| 'canceled'
	| 'unknown';

/** What live knows of an intent's newest task (api/ops/tasks.ts, TASKS_SQL). */
export type TaskFacts = {
	id: string;
	intent_id: string;
	intent: string;
	/** start: live starts a session for it. tell: a running session was told. */
	kind: 'start' | 'tell';
	agent: string;
	note: string | null;
	asked_by: string | null;
	place: string | null;
	created_at: string;
	/** When the service was asked for it. */
	asked_at: string | null;
	sent_at: string | null;
	error: string | null;
	/** The work landed. */
	delivered: boolean;
	question: string | null;
	pr_number: number | null;
	/** The claim now belongs to the session that has the task. */
	held: boolean;
	/** When the intent's claim was last taken. */
	claimed_at: string | null;
	expires_at: string | null;
	/** The commit its session said READY for since the task was handed over (I-462). */
	ready: string | null;
};

/** The start was asked for and nobody has answered yet. Anything after it is an outcome. */
export const ASKING = 'unconfirmed';
/** Decided, and not asked for yet. */
export const WAITING = 'waiting';
/** Longer than three asks may take. A start still asking by then lost its answer. */
const ASKING_MS = 2 * 60_000;

export const asking = (t: Pick<TaskFacts, 'error' | 'asked_at' | 'created_at'>, now = Date.now()) =>
	t.error === ASKING && now - Date.parse(t.asked_at ?? t.created_at) < ASKING_MS;

export function taskState(t: TaskFacts, now = Date.now()): TaskState {
	if (t.error?.startsWith('withdrawn')) return 'canceled';
	if (t.error?.startsWith('refused')) return 'failed';
	if (t.delivered || (t.ready && t.pr_number)) return 'completed';
	if (t.question) return 'input-required';
	// Nobody was asked yet, so whatever a claim says, no agent of this task has stopped.
	if (t.error === WAITING) return 'submitted';
	if (t.held) return 'working';
	// Its session took the intent and let it go. Only a cloud worker owes a READY for its PR.
	if (t.claimed_at && Date.parse(t.claimed_at) >= Date.parse(t.created_at))
		return t.kind === 'tell' && t.pr_number ? 'completed' : 'failed';
	return t.sent_at || asking(t, now) ? 'submitted' : 'unknown';
}

/** A task that still has its agent. Nothing new starts for the intent meanwhile. */
export const underWay = (s: TaskState) =>
	s === 'submitted' || s === 'working' || s === 'input-required' || s === 'unknown';

/** "cloud-worker" and "session:1a2b3c4d" as a person reads them. */
export const agentLabel = (agent: string) =>
	agent.startsWith('session:') ? `session ${agent.slice('session:'.length)}` : 'cloud worker';

/** A claim runs out this long after the last call of the session that holds it. */
export const LEASE_MS = 10 * 60_000;
const SILENT_MS = 15 * 60_000;

/** The last sign of life: the session's last call, or the moment it was started or told. */
export const lastSign = (t: TaskFacts) =>
	t.held && t.expires_at
		? Date.parse(t.expires_at) - LEASE_MS
		: Date.parse(t.sent_at ?? t.created_at);

/** Shown only. Nothing is restarted or taken away for it. */
export function silentSince(t: TaskFacts, now = Date.now()): string | null {
	const state = taskState(t, now);
	const at = lastSign(t);
	const speaks = state === 'working' || (state === 'submitted' && !!t.sent_at);
	return speaks && now - at > SILENT_MS ? new Date(at).toISOString() : null;
}

/** One line for the card and the answer. Null once a task is withdrawn. clock writes a time. */
export function taskText(
	t: TaskFacts,
	now = Date.now(),
	clock: (iso: string) => string = (iso) => iso
): string | null {
	const says = stateText(t, now);
	const silent = silentSince(t, now);
	return says && silent ? `${says}, silent since ${clock(silent)}` : says;
}

function stateText(t: TaskFacts, now: number): string | null {
	const who = agentLabel(t.agent);
	const state = taskState(t, now);
	if (state === 'canceled') return null;
	if (state === 'completed')
		return t.ready || t.delivered
			? `${who} is done${t.ready ? `: READY ${t.ready.slice(0, 8)}` : ''}`
			: `${who} let it go with PR #${t.pr_number} open, without READY`;
	if (state === 'failed')
		return t.error
			? `no ${who} started: the start was refused`
			: `${who} stopped before READY${t.pr_number ? `, PR #${t.pr_number} is open` : ''}`;
	if (state === 'input-required') return `${who} waits for an answer`;
	if (state === 'working') return `${who} is working`;
	if (state === 'unknown') return `${who}: nobody knows whether it started`;
	if (t.kind === 'tell') return `waiting for ${who}`;
	if (t.error === WAITING) return `${who} starts as soon as there is room`;
	return t.sent_at ? `${who} started` : `${who} is being started`;
}

/** I-459: who asked a person, since when, and the answers they suggest. */
export type Question = {
	id: string;
	intent_id: string;
	question: string;
	at: string;
	agent: string | null;
	actor: string;
	session: string | null;
	answers: string[] | null;
	recommended: string | null;
};

/** I-459: whether further starts of cloud workers are stopped, and the words that say why. */
export type Brake = {
	id: string;
	at: string;
	title: string;
	actor: string;
	agent: string | null;
	on: boolean;
};
