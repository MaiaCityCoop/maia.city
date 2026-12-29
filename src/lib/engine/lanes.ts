// A film as an editor shows it: what lies in which lane, from which of its seconds on. The programs
// that cut the film say so (cut.ts).

/** One thing in a lane, in seconds of the film. `goes`: what it moves with, null if it stands by
 * itself; a shot has none, it is what the others go with. */
export type Clip = {
	id: string;
	at: number;
	seconds: number;
	text: string;
	color?: string;
	goes?: string | null;
};
/** `kind` is how it looks: every light has a lane, and all of them look alike. */
export type Lane = { id: string; kind: string; name: string; clips: Clip[]; empty: string };
/** Which row of its lane each clip lies in: the first that is free when it begins. */
export function rowsOf(clips: readonly Clip[]) {
	const row = new Map<string, number>();
	const ends: number[] = [];
	for (const { id, at, seconds } of clips.toSorted((a, b) => a.at - b.at)) {
		const free = ends.findIndex((end) => end <= at + 0.01);
		const mine = free < 0 ? ends.length : free;
		ends[mine] = at + seconds;
		row.set(id, mine);
	}
	return { row, count: Math.max(ends.length, 1) };
}
/** How far the marks of a ruler are apart, in seconds, so that their times have room. */
export const stepOf = (scale: number, room = 56) =>
	[1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * scale >= room) ?? 600;
