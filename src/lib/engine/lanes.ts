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
/** How far the marks of a ruler are apart, in seconds, so that their times have room. */
export const stepOf = (scale: number, room = 56) =>
	[1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * scale >= room) ?? 600;
