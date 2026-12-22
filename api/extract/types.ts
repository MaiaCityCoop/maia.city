// What every source adapter returns. An adapter turns a URL into raw data (metadata and
// the original text); it never touches the database and never writes prose. The pipeline
// (api/extract/ingest.ts) and the op (artifact.ingest) do the rest, the same for every source.
import type { Publisher } from '../zernio';
import type { Get } from './net';
import type { Transcriber } from './supadata';

/** An account a source credits as an author. */
export type Author = { name: string; url: string };

/** One timed line of a transcript, in seconds. */
export type Cue = { start: number; end: number; text: string };

/** What a source says about itself: cheap to read (oEmbed, Open Graph). */
export type Metadata = {
	title: string;
	/** The source's own blurb (og:description), a fallback when no model writes one. */
	blurb?: string;
	author?: string;
	/** The accounts the source credits, in order (a YouTube channel, profiles, the site): each
	 *  one's link and the name it goes by. artifact.ingest makes them the artifact's authors. */
	by?: Author[];
	publishedAt?: string;
	thumbnailUrl?: string;
	/** Platform extras kept on the artifact as meta (channel, video id, site name, ...). */
	extra?: Record<string, unknown>;
};

/** The original's text as Markdown, and where it came from. */
export type Source = { text: string; via: string; language?: string; cues?: Cue[] };

/** What an adapter may use: the guarded GET, Zernio, and the video transcriber when set. */
export type AdapterContext = { get: Get; zernio: Publisher; transcriber: Transcriber | null };

export type Adapter = {
	/** Becomes artifact.subtype. */
	id: string;
	kind: 'video' | 'article' | 'paper' | 'doc' | 'code';
	match(url: URL): boolean;
	/** The one address a link is kept under (the dedupe key); the URL as given when absent. */
	canonical?(url: URL): string;
	read(url: URL, ctx: AdapterContext): Promise<{ metadata: Metadata; source: Source | null }>;
};
