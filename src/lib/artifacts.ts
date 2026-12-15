// The artifacts library: what an artifact is in the browser, where it opens and how its source
// is named.
import { bytes, short } from './format';

// A file we store or a link elsewhere (the same rule as api/shared/artifact-group.ts).
export type ArtifactGroup = 'file' | 'link';
export const artifactGroup = (r: {
	blob_hash?: string | null;
	url?: string | null;
}): ArtifactGroup => (r.blob_hash ? 'file' : 'link');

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

/** An artifact as the library lists it. */
export type LibraryArtifact = Artifact & { created_at: string; refs: number };

/** I-169: how an artifact's source is named in the browser. */
export const SUBTYPE_LABEL: Record<string, string> = {
	youtube: 'YouTube',
	web: 'Web'
};
export const subtypeLabel = (s: string) => SUBTYPE_LABEL[s] ?? s;

/** Where an artifact opens: its link; a stored file opens through openBlob (I-192). */
export const artifactHref = (r: Artifact): string | null => r.url;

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
