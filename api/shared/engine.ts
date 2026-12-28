// What the engine's ops answer, for the API that writes it and the app that reads it.

/** What a document is: code, a thing made with it, a place, or a film shot there. */
export const DOC_KINDS = ['program', 'asset', 'world', 'timeline'] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** The branch every document has from its first version on. */
export const MAIN = 'main';

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type Data = { [key: string]: Json };
/** Another document at a branch (it follows) or at one exact version (it stays). */
export type Link = { doc: string; at: string };

/** What one version of a document holds: its settings, and its files by path. */
export type Content = { data: Data; files: Record<string, string> };

export type DocRef = { name: string; version: string; fixed: boolean; updated_at: string };
export type DocRow = { id: string; kind: DocKind; title: string; refs: DocRef[] };

/** One version in a document's history. */
export type Version = {
	version: string;
	parents: string[];
	message: string;
	author: string;
	/** The agent that wrote it for the author, or null. */
	agent: string | null;
	at: string;
};

/** Lines out and lines in, from line `line` (1 is the first) of the older text on. */
export type Hunk = { line: number; out: string[]; in: string[] };
export type FileChange = { path: string; change: 'added' | 'removed' | 'edited'; hunks: Hunk[] };
export type DataChange = { path: string; from: Json | undefined; to: Json | undefined };
export type Changes = { data: DataChange[]; files: FileChange[] };

/** One place that both sides changed since they parted, and not to the same. */
export type Conflict = { path: string; into: string; from: string };

/** A document as a page plays it; a program with its built WASM, where there is one. */
export type Loaded = Content & {
	id: string;
	kind: DocKind;
	title: string;
	version: string;
	/** Programs with Rust in them: the hash of that source, and what became of it. */
	build?: {
		source: string;
		ok: boolean | null;
		url: string | null;
		hash: string | null;
		log: string;
	};
};
/** A document with everything it links to, each at its exact version, under one hash. */
export type Manifest = { hash: string; root: string; docs: Record<string, Loaded> };

/** How a link is named in a manifest's docs. */
export const linkKey = (l: Link) => `${l.doc}@${l.at}`;
