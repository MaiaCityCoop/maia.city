// What one of the engine's apps is showing: a document with all it links to, any of them at
// another branch or version than its link says, and a second state beside it to compare. The apps
// and the version aside share this one state. It only shows: every change is an agent's, by op.
import {
	type Content,
	type DocKind,
	type DocRow,
	linkKey,
	MAIN,
	type Manifest
} from '../../../api/shared';
import { op, query } from '../data.svelte';
import { everyPage } from '../pages';
import { unfolded } from './composite';

/** Names a branch or version for some documents, by id; every other one is as its link says. */
export type Picks = Record<string, string>;
/** How often an open page asks what has changed: an agent's edit shows by itself. */
const EVERY_MS = 5_000;

export const docsOf = (kind?: DocKind) =>
	query(() => everyPage((page) => op<DocRow[]>('engine.docs', { kind, ...page })), {
		every: EVERY_MS
	});

/** Every document of a kind with its settings, for a page of cards. */
export function readingOf<D>(kind: DocKind) {
	const docs = docsOf(kind);
	/** A version never changes, so each is read once. */
	const read = new Map<string, Promise<D>>();
	const dataOf = ({ id, refs }: DocRow): Promise<D> => {
		const at = refs.find((r) => r.name === MAIN)?.version ?? MAIN;
		const known = read.get(`${id}@${at}`);
		if (known) return known;
		const asked = op<Omit<Content, 'data'> & { data: D }>('engine.read', { id, at }).then(
			(c) => c.data
		);
		read.set(`${id}@${at}`, asked);
		// What failed is asked for again with the next look.
		asked.catch(() => read.delete(`${id}@${at}`));
		return asked;
	};
	const all = query(() => {
		const rows = docs.value;
		return rows
			? Promise.all(rows.map(async (d) => ({ ...(await dataOf(d)), id: d.id, title: d.title })))
			: Promise.resolve(undefined);
	});
	return {
		get value() {
			return all.value;
		},
		get error() {
			return docs.error ?? all.error;
		}
	};
}

const load = (id: string | null, picks: Picks) =>
	id
		? op<Manifest>('engine.load', { id, at: picks[id] ?? MAIN, with: picks }).then(unfolded)
		: Promise.resolve(null);

export class Viewed {
	/** The document in view. */
	root = $state<string | null>(null);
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
	readonly doc = $derived(this.docs[0] ?? null);

	open(id: string) {
		this.root = id;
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
