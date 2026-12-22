// Where an artifact's content lives, the one rule the Artifacts page and the dashboard count
// by. An artifact is a file we store or a link elsewhere, nothing else.
export type ArtifactGroup = 'file' | 'link';

type Target = { blob_hash?: string | null; url?: string | null };

export function artifactGroup(r: Target): ArtifactGroup {
	return r.blob_hash ? 'file' : 'link';
}
