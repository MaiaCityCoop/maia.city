// What one of the engine's apps is showing: a document with all it links to, any of them at
// another branch or version than its link says, and a second state beside it to compare. The apps
// and the version aside share this one state. It only shows: every change is an agent's, by op.
import { type DocKind, type DocRow, linkKey, MAIN, type Manifest } from '../../../api/shared';
import { op, query } from '../data.svelte';

/** Names a branch or version for some documents, by id; every other one is as its link says. */
export type Picks = Record<string, string>;
/** How often an open page asks what has changed: an agent's edit shows by itself. */
const EVERY_MS = 5_000;

export const docsOf = (kind?: DocKind) =>
	query(() => op<DocRow[]>('engine.docs', kind ? { kind } : {}), { every: EVERY_MS });

const load = (id: string | null, picks: Picks) =>
	id
		? op<Manifest>('engine.load', { id, at: picks[id] ?? MAIN, with: picks })
		: Promise.resolve(null);

export class Viewed {
	/** The document in view, and the one of all its documents that the aside is about. */
	root = $state<string | null>(null);
	focus = $state<string | null>(null);
	picks = $state<Picks>({});
	/** The state beside it: this document at that version, all else the same. */
	against = $state<{ doc: string; at: string } | null>(null);

	#loaded = query(() => load(this.root, { ...this.picks }), { every: EVERY_MS });
	#beside = query(
		() =>
			this.against
				? load(this.root, { ...this.picks, [this.against.doc]: this.against.at })
				: Promise.resolve(null),
		{ every: EVERY_MS }
	);
	readonly manifest = $derived.by(() => {
		const m = this.#loaded.value;
		// The answer for another document than the one asked for now is an old one.
		return m && m.docs[m.root].id === this.root ? m : null;
	});
	readonly beside = $derived(this.against ? (this.#beside.value ?? null) : null);
	readonly error = $derived(this.#loaded.error ?? this.#beside.error);
	/** Every document in it, once, the one in view first. */
	readonly docs = $derived.by(() => {
		const m = this.manifest;
		if (!m) return [];
		const all = [m.docs[m.root], ...Object.values(m.docs)];
		return all.filter((d, i) => all.findIndex((o) => o.id === d.id) === i);
	});
	readonly doc = $derived(this.docs.find((d) => d.id === this.focus) ?? this.docs[0] ?? null);

	open(id: string) {
		this.root = id;
		this.focus = id;
		this.picks = {};
		this.against = null;
	}
	at = (id: string) => this.picks[id] ?? this.#linked(id);
	/** What the links in view say about a document, when nothing else was picked. */
	#linked(id: string) {
		const key = Object.entries(this.manifest?.docs ?? {}).find(([, d]) => d.id === id)?.[0];
		return key?.slice(linkKey({ doc: id, at: '' }).length) || MAIN;
	}
	pick(id: string, at: string) {
		this.picks = { ...this.picks, [id]: at };
		this.against = null;
	}
}
