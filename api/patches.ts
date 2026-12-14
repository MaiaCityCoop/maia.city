// I-462: whether two changes of one file meet, read from GitHub's own diffs. Both diffs start at
// the same commit, so their old line numbers speak about the same text. Pure.

/** One changed file of a comparison. patch is missing for a binary or very large file. */
export type Changed = {
	path: string;
	status: string;
	previous?: string;
	patch?: string;
	blob?: string;
};

/** GitHub answers at most this many files: a longer comparison is not the whole one. */
export const MOST_FILES = 300;

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+/;

/** The old lines a patch replaces, and the gaps it inserts into, as ranges [from, to]. */
export function touchedLines(patch: string): [number, number][] {
	const out: [number, number][] = [];
	let line = 0;
	for (const l of patch.split('\n')) {
		const hunk = HUNK.exec(l);
		if (hunk) line = Number(hunk[1]) + (hunk[2] === '0' ? 1 : 0);
		else if (l.startsWith('-')) out.push([line, line++]);
		else if (l.startsWith('+')) out.push([line - 1, line]);
		else if (!l.startsWith('\\')) line++;
	}
	return out;
}

const meet = (ours: string, theirs: string) => {
	const other = touchedLines(theirs);
	return touchedLines(ours).some(([a, b]) => other.some(([c, d]) => a <= d && c <= b));
};

/** The files both sides changed in the same place since they parted. */
export function conflicting(ours: Changed[], theirs: Changed[]): string[] {
	const other = new Map(theirs.map((f) => [f.path, f]));
	for (const f of theirs) if (f.previous) other.set(f.previous, f);
	return ours
		.filter((f) => {
			const t = other.get(f.path) ?? (f.previous ? other.get(f.previous) : undefined);
			if (!t || (f.blob && f.blob === t.blob && f.status === t.status)) return false;
			if (f.status !== 'modified' || t.status !== 'modified') return true;
			return f.patch === undefined || t.patch === undefined || meet(f.patch, t.patch);
		})
		.map((f) => f.path);
}
