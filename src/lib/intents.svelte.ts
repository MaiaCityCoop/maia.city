import { op } from './data.svelte';
import { bytes, short } from './format';
import { subscribeLive, type LiveHandle, type LiveStatus, type LiveSubscription } from './live';
import { seedKey, seeded } from './live/seed';
import { SCHEMA, seedStore, takeHandle, userKey } from './session';

export { STATE_HINT, STATE_LABEL, STATES, type State } from './stages';
import type { Revision, State } from './stages';
import {
	type Brake,
	type IntentChecks,
	type PrFacts,
	type Question,
	type ReviewFacts,
	type TaskFacts,
	WAITING
} from '../../api/shared';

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

export type { Todo } from './done-when';
import type { Todo } from './done-when';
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
	/** Live's own facts (READY, a verdict); no op lets a caller write them. */
	data?: unknown;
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
	/** Its lifecycle: draft, active or retired. */
	state?: string;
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
	/** I-486: reviewView's step in words, who acts now, the round and the findings. */
	review?: {
		step: string;
		says: string;
		on: string;
		head: string;
		round: number;
		findings: string | null;
	} | null;
	goal: string;
	research: string;
	todos: Todo[];
	/** I-463: what verifying its current commit showed; missing in an answer stored before. */
	checks?: IntentChecks;
	artifacts: Artifact[];
	trace: Trace[];
	gates: Gate[];
	/** I-88: intents that reference this one, directly or in their trace. */
	referenced_by?: { id: string; name: string; title: string }[];
};

export type Write = { id: string; txid: string };

/** I-459: one fact about an intent, or about the whole board (no intent). */
type Fact = { intent: string | null; kind: string; data: unknown };

/**
 * The intent board as live queries; transport-agnostic (see src/lib/live). Two feeds: the cards, and
 * every fact beside them. A feed is a connection, so a new fact is a new kind in the second one.
 */
export class Board {
	intents = $state<IntentCard[]>([]);
	#facts = $state.raw<Fact[]>([]);
	claims = $derived(this.#all<ClaimRow>('claim'));
	/** I-220: what each open PR waits on, by PR number, pushed as GitHub's webhook reports it. */
	prs = $derived(
		Object.fromEntries(
			this.#all<{ pr_number: number; facts: PrFacts }>('pr').map((r) => [r.pr_number, r.facts])
		) as Record<number, PrFacts>
	);
	/** I-459: the newest task of each intent an agent was given, by intent. */
	tasks = $derived(this.#byIntent<TaskFacts>('task'));
	/** I-459: the open question of each intent, by intent. */
	questions = $derived(this.#byIntent<Question>('question'));
	/** I-459: the newest word on whether cloud workers may start. */
	brake = $derived(this.#all<Brake>('brake')[0]);
	/** I-462: where each finished intent stands between READY and its submission, by intent. */
	reviews = $derived(this.#byIntent<ReviewFacts>('review'));
	status = $state<LiveStatus>('connecting');
	#cardsError = $state<string | null>(null);
	#factsError = $state<string | null>(null);

	#subs: LiveSubscription<unknown>[] = [];

	#all<T>(kind: string) {
		return this.#facts.filter((f) => f.kind === kind).map((f) => f.data as T);
	}
	#byIntent<T>(kind: string): Record<string, T> {
		return Object.fromEntries(
			this.#facts.filter((f) => f.kind === kind).map((f) => [f.intent, f.data as T])
		);
	}

	/** What a feed says is wrong. Cards without their facts would look free when they are not. */
	get error() {
		return this.#cardsError ?? this.#factsError;
	}

	/** Paints from the stored rows at once, then follows the live queries (I-18). */
	start() {
		const follow = <Row>(name: string) =>
			seeded<Row>(
				() => subscribeLive<Row>(firstFromBoot(name)),
				seedStore,
				seedKey(userKey(), name, SCHEMA)
			);
		const cards = follow<IntentCard>('intent.live');
		cards.onChange(({ rows, status, error }) => {
			this.intents = rows;
			this.status = status;
			this.#cardsError = error;
		});
		const facts = follow<Fact>('intent.live_facts');
		facts.onChange(({ rows, error }) => {
			this.#facts = rows;
			this.#factsError = error;
		});
		this.#subs = [cards, facts] as LiveSubscription<unknown>[];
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
