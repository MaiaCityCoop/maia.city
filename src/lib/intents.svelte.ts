import { op } from './data.svelte';
import { bytes, short } from './format';
import { subscribeLive, type LiveHandle, type LiveStatus, type LiveSubscription } from './live';
import { seedKey, seeded } from './live/seed';
import { SCHEMA, seedStore, takeHandle, userKey } from './session';

export { STATE_HINT, STATE_LABEL, STATES, type State } from './stages';
import type { Revision, State } from './stages';
import { type Brake, type PrFacts, type Question, type TaskFacts, WAITING } from '../../api/shared';

export type IntentCard = Revision & {
	id: string;
	seq: number;
	title: string;
	description: string;
	state: State;
	position: number;
	branch: string | null;
	pr_number: number | null;
	updated_at: string;
	state_since: string;
	/** I-12: delegated to an agent kind ('claude'), dispatched by the master session. */
	delegate_to?: string | null;
	/** I-49: the question it waits on a person for, shown on its card. */
	needs_decision?: string | null;
	waits?: { name: string; level: string; state: string }[] | null;
	progress?: import('./progress').Counts;
};

/** I-8: who holds an intent's claim, and until when (compared with the client's clock). */
export type ClaimRow = {
	intent_id: string;
	agent: string | null;
	actor: string;
	claimed_at: string;
	expires_at: string;
};

export type Todo = { id: string; title: string; done: boolean; dropped?: string | null };
export type Artifact = {
	id: string;
	kind: string;
	title: string;
	note: string;
	url: string | null;
	blob_hash: string | null;
	blob_size?: number | null;
	blob_type?: string | null;
	/** I-169: set on links read by artifact.ingest. */
	subtype?: string | null;
	description?: string | null;
	summary?: string | null;
	source_hash?: string | null;
	/** I-284: the picture's own blob, for a fresh link when thumbnail_url expired. */
	thumbnail_hash?: string | null;
	thumbnail_url?: string | null;
	status?: 'ready' | 'partial';
	meta?: Record<string, unknown>;
};

/** I-169: how an artifact's source is named in the browser. */
export const SUBTYPE_LABEL: Record<string, string> = { youtube: 'YouTube', web: 'Web' };
export const subtypeLabel = (s: string) => SUBTYPE_LABEL[s] ?? s;

/** The repository an intent's PR, branch and merge commit live in. */
export const REPO = 'https://github.com/MaiaCityCoop/maia.city';

/** Where an artifact opens: its link; a stored file opens through openBlob (I-192). */
export const artifactHref = (r: Artifact): string | null => r.url;
export type Trace = {
	id: string;
	kind: string;
	title: string;
	description: string;
	summary: string;
	outcome: 'ok' | 'fail' | 'open';
	artifacts: Artifact[];
	/** The agent (OAuth client) that wrote it, if not written in the browser. */
	agent?: string | null;
	session: string | null;
	actor: string;
	at: string;
};
export type Gate = {
	id: string;
	name: string;
	title: string;
	description: string;
	runner: string;
	rule: string;
	strength: string;
	scope: 'global' | 'referenced';
	baseline: number | null;
	required: boolean;
	pass: boolean | null;
	/** I-69: the one Skill it belongs to; null until set. */
	skill?: string | null;
};
export type IntentDetail = IntentCard & {
	merge_sha?: string | null;
	claim?: {
		session: string;
		agent: string | null;
		actor: string;
		claimed_at: string;
		expires_at: string;
	} | null;
	name: string;
	asked?: Question | null;
	task?: { agent: string; says: string | null; asked_by: string | null } | null;
	goal: string;
	research: string;
	todos: Todo[];
	artifacts: Artifact[];
	trace: Trace[];
	gates: Gate[];
	/** I-88: intents that reference this one, directly or in their trace. */
	referenced_by?: { id: string; name: string; title: string }[];
};

export type Write = { id: string; txid: string };

/** The intent board as live queries; transport-agnostic (see src/lib/live). */
export class Board {
	intents = $state<IntentCard[]>([]);
	claims = $state<ClaimRow[]>([]);
	/** I-220: what each open PR waits on, by PR number, pushed as GitHub's webhook reports it. */
	prs = $state<Record<number, PrFacts>>({});
	/** I-459: the newest task of each intent an agent was given, by intent. */
	tasks = $state<Record<string, TaskFacts>>({});
	/** I-459: the open question of each intent, by intent. */
	questions = $state<Record<string, Question>>({});
	/** I-459: the newest word on whether cloud workers may start. */
	brake = $state<Brake | undefined>();
	status = $state<LiveStatus>('connecting');
	error = $state<string | null>(null);

	#subs: LiveSubscription<unknown>[] = [];
	#main?: LiveSubscription<IntentCard>;

	/** Paints from the stored rows at once, then follows the live queries (I-18). */
	start() {
		const user = userKey();
		this.#main = seeded<IntentCard>(
			() => subscribeLive<IntentCard>(firstFromBoot('intent.live')),
			seedStore,
			seedKey(user, 'intent.live', SCHEMA)
		);
		this.#main.onChange(({ rows, status, error }) => {
			this.intents = rows;
			this.status = status;
			this.error = error;
		});
		const claims = seeded<ClaimRow>(
			() => subscribeLive(firstFromBoot('intent.live_claims')),
			seedStore,
			seedKey(user, 'intent.live_claims', SCHEMA)
		);
		claims.onChange(({ rows }) => (this.claims = rows));
		const prs = seeded<{ pr_number: number; facts: PrFacts }>(
			() => subscribeLive(firstFromBoot('intent.live_prs')),
			seedStore,
			seedKey(user, 'intent.live_prs', SCHEMA)
		);
		prs.onChange(
			({ rows }) => (this.prs = Object.fromEntries(rows.map((r) => [r.pr_number, r.facts])))
		);
		const tasks = seeded<TaskFacts>(
			() => subscribeLive(firstFromBoot('intent.live_tasks')),
			seedStore,
			seedKey(user, 'intent.live_tasks', SCHEMA)
		);
		tasks.onChange(
			({ rows }) => (this.tasks = Object.fromEntries(rows.map((r) => [r.intent_id, r])))
		);
		const questions = seeded<Question>(
			() => subscribeLive(firstFromBoot('intent.live_questions')),
			seedStore,
			seedKey(user, 'intent.live_questions', SCHEMA)
		);
		questions.onChange(
			({ rows }) => (this.questions = Object.fromEntries(rows.map((r) => [r.intent_id, r])))
		);
		const brake = seeded<Brake>(
			() => subscribeLive(firstFromBoot('agent.live_brake')),
			seedStore,
			seedKey(user, 'agent.live_brake', SCHEMA)
		);
		brake.onChange(({ rows }) => (this.brake = rows[0]));
		this.#subs = [this.#main, claims, prs, tasks, questions, brake] as LiveSubscription<unknown>[];
	}

	stop() {
		for (const s of this.#subs) s.close();
	}

	/** How many decided starts wait for room. */
	get waiting() {
		return Object.values(this.tasks).filter((t) => t.error === WAITING).length;
	}

	/** The claim on an intent while its lease runs (now: the caller's clock tick). */
	claimOf(id: string, now = Date.now()) {
		return this.claims.find((c) => c.intent_id === id && new Date(c.expires_at).getTime() > now);
	}
}

/**
 * Reads an open intent page again as soon as live says it changed, one read at a time. Where the
 * feed cannot be followed the page's own interval stays. Returns how to stop.
 */
export function followIntent(intent: string, read: () => Promise<unknown>) {
	let seen: string | undefined;
	let sub: LiveSubscription<object> | undefined;
	let stopped = false;
	let reading = false;
	let again = false;
	const refresh = async () => {
		again = true;
		if (reading) return;
		reading = true;
		while (again && !stopped) {
			again = false;
			await read();
		}
		reading = false;
	};
	subscribeLive<object>(() => op<LiveHandle>('intent.live_page', { intent })).then(
		(s) => {
			if (stopped) return s.close();
			sub = s;
			s.onChange(({ rows }) => {
				if (!rows.length) return;
				const next = JSON.stringify(rows);
				if (seen !== undefined && next !== seen) void refresh();
				seen = next;
			});
		},
		() => {}
	);
	return () => {
		stopped = true;
		sub?.close();
	};
}

/** The boot call's handle the first time, a freshly sealed one for every renewal. */
function firstFromBoot(name: string) {
	let first = takeHandle(name);
	return () => {
		const h = first;
		first = undefined;
		return h ? Promise.resolve(h) : op<LiveHandle>(name);
	};
}

/** An artifact as the library lists it. */
export type LibraryArtifact = Artifact & { created_at: string; refs: number };

export { artifactGroup, type ArtifactGroup } from '../../api/shared';

/** One line saying where an artifact comes from: its site, or its hash and size. */
export function artifactSource(r: Artifact): string {
	if (r.blob_hash)
		return [`b3:${short(r.blob_hash, 10)}`, bytes(r.blob_size), r.blob_type]
			.filter(Boolean)
			.join(' · ');
	if (r.url) {
		try {
			const u = new URL(r.url);
			return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`;
		} catch {
			return r.url;
		}
	}
	return '';
}
