// The rounds people walk, run and ride by the river, found on the map's own paths and over the
// pavements of its bridges.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { roundOf, smoothRound, waysOf } from '../../lake/life/folk/round';
import type { Ways } from '../../people/loops';
import type { Site } from '../lawn/plan';
import { LANES } from './cast';

/** Corners of the rounds; between them the shortest mapped way counts. The first goes down the
 * lawns and back under the trees, over both road bridges, the second up to the railway, the
 * third round the museum's island. */
export const ROUNDS: readonly (readonly Pt[])[] = [
	[
		[60, 1180],
		[-180, 1390],
		[-420, 1590],
		[-530, 1685],
		[-612, 1605],
		[-420, 1470],
		[-150, 1262],
		[40, 1100]
	],
	[
		[-560, 1712],
		[-760, 1850],
		[-900, 1985],
		[-985, 2110],
		[-900, 1985],
		[-760, 1850]
	],
	[
		[285, 905],
		[510, 735],
		[694, 587],
		[866, 705],
		[640, 985],
		[433, 1036]
	],
	// Up the left bank under the old trees and back, and the short ends of both banks in the south.
	[
		[-642, 1633],
		[-781, 1748],
		[-861, 1812],
		[-955, 1882],
		[-861, 1812],
		[-784, 1743]
	],
	[
		[-1211, 2274],
		[-1169, 2193],
		[-1158, 2162],
		[-1187, 2208],
		[-1225, 2268]
	],
	[
		[-1009, 2126],
		[-1102, 2221],
		[-1111, 2296],
		[-1052, 2195]
	],
	// From the Reichenbachbrücke to the Corneliusbrücke on either side.
	[
		[100, 1167],
		[172, 1118],
		[230, 1137],
		[172, 1118]
	],
	[
		[86, 1050],
		[223, 956],
		[303, 898],
		[223, 956]
	]
];
/** Pavements of bridges the map has no path for. Their ends meet the nearest path there is. */
const OVER: readonly (readonly Pt[])[] = [
	[
		[288, 909],
		[303.4, 917.2],
		[330.6, 952.2],
		[345.2, 971.4],
		[395.6, 1035.8],
		[433, 1036]
	],
	[
		[694, 587],
		[719, 590],
		[757, 615],
		[819, 641.5],
		[868, 656],
		[866, 705]
	]
];

/** Two tables of ways as one. */
export function joined(a: Ways, b: Ways): Ways {
	const before = a.at.length / 4;
	const at = [...a.at];
	for (const v of b.at) at.push(v);
	return { at, loops: [...a.loops, ...b.loops.map((l) => ({ ...l, start: l.start + before }))] };
}

/** The rounds in one table, as the people's shader reads them. */
export function roundsOf(site: Site, ground: HeightAt): Ways {
	type Path = { line: readonly Pt[]; kind: string; levels: [] };
	const paths = site.ways.map(
		({ line, cycle }): Path => ({
			line,
			kind: cycle ? 'cycleway' : 'path',
			levels: []
		})
	);
	const meets = ([x, z]: Pt): Pt => {
		let best: Pt = [x, z];
		let least = 30;
		for (const { line } of paths)
			for (const p of line) {
				const off = Math.hypot(p[0] - x, p[1] - z);
				if (off < least) [best, least] = [p, off];
			}
		return best;
	};
	const over = OVER.map((line) => [meets(line[0]!), ...line.slice(1, -1), meets(line.at(-1)!)]);
	for (const line of over) paths.push({ line, kind: 'path', levels: [] });
	return ROUNDS.map((corners) => roundOf(paths, corners))
		.filter((line) => line.length > 7)
		.map((line) => waysOf(smoothRound(line, 0.8), LANES, ground))
		.reduce(joined, { at: [], loops: [] });
}
