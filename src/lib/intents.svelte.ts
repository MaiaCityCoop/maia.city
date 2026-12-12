import { op } from './data.svelte';
import { bytes, short } from './format';
import { subscribeLive, type LiveHandle, type LiveStatus, type LiveSubscription } from './live';
import { seedKey, seeded } from './live/seed';
import { SCHEMA, seedStore, takeHandle, userKey } from './session';

export { STATE_HINT, STATE_LABEL, STATES, type State } from './stages';
import type { State } from './stages';
import type { PrFacts } from '../../api/shared';

export type IntentCard = {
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
	phase?: string | null;
	revision_state?: string | null;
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
	requires = $state<{ from_id: string; to_id: string }[]>([]);
	claims = $state<ClaimRow[]>([]);
	/** I-220: what each open PR waits on, by PR number, pushed as GitHub's webhook reports it. */
	prs = $state<Record<number, PrFacts>>({});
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
		const gates = seeded<{ from_id: string; to_id: string }>(
			() => subscribeLive(firstFromBoot('intent.live_gates')),
			seedStore,
			seedKey(user, 'intent.live_gates', SCHEMA)
		);
		gates.onChange(({ rows }) => (this.requires = rows));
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
		this.#subs = [this.#main, gates, claims, prs] as LiveSubscription<unknown>[];
	}

	stop() {
		for (const s of this.#subs) s.close();
	}

	/** The claim on an intent while its lease runs (now: the caller's clock tick). */
	claimOf(id: string, now = Date.now()) {
		return this.claims.find((c) => c.intent_id === id && new Date(c.expires_at).getTime() > now);
	}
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
