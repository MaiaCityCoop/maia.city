// What the engine's ops answer, for the API that writes it and the app that reads it.

/** What a document is: code, a thing made with it, a place, or a film shot there. */
export const DOC_KINDS = ['program', 'asset', 'world', 'timeline'] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** What a sound in a film is: each kind has a lane of its own. */
export const SOUND_LANES = ['voice', 'music', 'effect'] as const;

/** The branch every document has from its first version on. */
export const MAIN = 'main';
/** The most documents that one world, film or pack may be made of. */
export const MOST_DOCS = 200;

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type Data = { [key: string]: Json };
/** Another document at a branch (it follows) or at one exact version (it stays). */
export type Link = { doc: string; at: string };

/** What one version of a document holds: its settings, and its files by path. */
export type Content = { data: Data; files: Record<string, string> };

export type DocRef = { name: string; version: string; fixed: boolean; updated_at: string };
export type DocRow = {
	id: string;
	kind: DocKind;
	title: string;
	/** The shelf of the Library it is on, if somebody put it on one. */
	category: string | null;
	refs: DocRef[];
};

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

/** How a run went on one device, in numbers: what every view of the engine reports, always in this
 * shape. Milliseconds unless said otherwise. */
export type Spread = { p50: number; p95: number; p99: number; max: number };
export type Trace = {
	v: 1;
	/** Every document that played, by id, at its exact version. */
	docs: Record<string, string>;
	device: { kind: string; browser: string; gpu: string; screen: string };
	/** The picture, in pixels. */
	size: [number, number];
	/** How it ended: looked at and left, an error, or the browser closed the page. */
	ended: 'left' | 'error' | 'killed';
	error?: string;
	/** From the first request to the first picture. */
	load: number;
	/** What of it the programs took to grow things (`grown`) and the kernel to make them ready with
	 * their shaders (`kernel`), and the GPU to draw all of it once (`first`); the rest is waiting for
	 * files. */
	loading?: Record<string, number>;
	/** Seconds that moved, and the pictures drawn in them. */
	seconds: number;
	frames: number;
	/** From one picture to the next, and the share (0 to 1) that came too late for 60 a second. */
	frame: Spread | null;
	late: number;
	/** The last quarter's average picture against the first's: above 1 the device slowed down. */
	heat: number | null;
	/** From handing a picture to the GPU until it is done, in some of the pictures. */
	gpu: Spread | null;
	/** Each of the GPU's passes on its own, where the browser tells: shadow, scene, the look's. */
	passes?: Record<string, Spread>;
	/** Each step program's time for one picture, by its document. */
	programs: Record<string, Spread>;
	/** What stands in the world, and how many triangles the last picture had of it. */
	work: { places: number; triangles: number };
	/** Up to which level the look's passes were drawn at the end; 3: none was left out. */
	level?: number;
	/** A film's sound, if it has any: what the browser says of it, whether it is switched on, how many
	 * sounds there are and are here, how often it began, the loudest moment of its mix (1 is full), and
	 * whether its clock stood although it should have run; `held`: seconds the picture stood for it;
	 * `jumps`: how often it was sent to another second while it was heard. */
	sound?: {
		state: string;
		on: boolean;
		all: number;
		here: number;
		starts: number;
		peak: number;
		deaf: boolean;
		held?: number;
		jumps?: number;
	};
	/** The clips a film showed: how many pictures of them came, the milliseconds from one to the next,
	 * how often one was sent to another second while it was seen, and in which share of the film's
	 * pictures it ran at another speed to catch up. */
	clips?: { pictures: number; gap: Spread | null; sent: number; sped: number };
	/** The slowest pictures and the second of the world or film they were at; `beat`: the longest the
	 * browser itself let the page wait meanwhile. */
	worst: { second: number; ms: number; beat?: number }[];
};
