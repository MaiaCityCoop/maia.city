// Along a line and round a box: what the page asks for too, so it needs no library for clipping.
import type { Box, Pt } from '../../../city/geo';

export const pad = (b: Box, by: number): Box => ({
	minX: b.minX - by,
	minZ: b.minZ - by,
	maxX: b.maxX + by,
	maxZ: b.maxZ + by
});

export const lengthOf = (line: readonly Pt[]): number =>
	line.reduce(
		(sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0),
		0
	);

export type Station = { at: Pt; dir: Pt; d: number };
/** Points along a line every `step` metres, with the direction there. */
export function* along(line: readonly Pt[], step: number, first = 0): Generator<Station> {
	let next = first;
	let done = 0;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		if (!long) continue;
		const dir: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		for (; next <= done + long; next += step)
			yield { at: [a[0] + dir[0] * (next - done), a[1] + dir[1] * (next - done)], dir, d: next };
		done += long;
	}
}
