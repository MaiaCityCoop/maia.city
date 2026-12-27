// Where the U and the S stand in the street: at the top of the stairs nearest to every station of
// the timetable. Stations whose real ways in are drawn (engine/under) have their own signs.
import type { Pt } from '../../city/geo';
import type { Baked } from '../../engine/parts';
import { readStreets } from '../../engine/traffic/network/streets';
import { readWays, type UnderMeta } from '../../engine/under/data';
import type { Arrays } from '../../city/pack';
import type { Pattern } from './feed';
import { FLOOR, type Ground, Patch } from './patch';

export type Letter = { of: 'u' | 's'; at: Pt; heading: number };
type Asset = { meta: unknown; arrays: Arrays };

/** Metres from a station to stairs that lead to it, and between two signs of it. */
const REACH = 120;
const APART = 28;
const MOST = 4;
/** Metres from a station up to which a drawn way in is its own. */
const DRAWN = 130;
/** Metres from the stairs up to which a sign looks for room. */
const ROUND = 7;

const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Every station once for the U-Bahn and once for the S-Bahn, in the middle of its platforms. */
function stationsOf(patterns: Pattern[]): { of: 'u' | 's'; at: Pt }[] {
	const found = new Map<string, { of: 'u' | 's'; all: Map<string, Pt> }>();
	for (const { kind, calls } of patterns) {
		if (kind !== 'u' && kind !== 's') continue;
		for (const { name, x, z, inside } of calls) {
			if (!inside) continue;
			const key = `${kind} ${name}`;
			const own = found.get(key) ?? { of: kind, all: new Map() };
			own.all.set(`${x} ${z}`, [x, z]);
			found.set(key, own);
		}
	}
	return [...found.keys()].sort().map((key) => {
		const { of, all } = found.get(key)!;
		const list = [...all.values()];
		const mean = (i: 0 | 1) => list.reduce((n, p) => n + p[i], 0) / list.length;
		return { of, at: [mean(0), mean(1)] };
	});
}

/** The nearest open ground to a point, a step away from everything else. */
function roomAt(ground: Ground, near: Pt, most: number): Pt | null {
	const patch = new Patch(ground, ...near);
	for (let r = 0.6; r <= most; r += 0.3)
		for (let k = 0; k < 24; k++) {
			const a = (k / 24) * Math.PI * 2;
			const at: Pt = [near[0] + Math.sin(a) * r, near[1] - Math.cos(a) * r];
			if (patch.worst(...at, 0.6) === FLOOR.open && !ground.walls.blocks(...at, 0.5)) return at;
		}
	return null;
}

export function placeLetters(
	ground: Ground,
	patterns: Pattern[],
	streets: Asset,
	under: Asset
): Letter[] {
	const { plans } = readWays({ meta: under.meta as UnderMeta, arrays: under.arrays });
	const drawn = plans.flatMap((p) => p.entrances.map((e): Pt => [e.ring[0]![0], e.ring[0]![1]]));
	const stairs = readStreets({ streets } as unknown as Baked)
		.filter((s) => s.kind === 'steps')
		.flatMap(({ line }) => [
			{ at: line[0]!, to: line.at(-1)! },
			{ at: line.at(-1)!, to: line[0]! }
		]);
	return stationsOf(patterns).flatMap(({ of, at }) => {
		if (drawn.some((p) => far(p, at) < DRAWN)) return [];
		const near = stairs
			.filter((s) => far(s.at, at) < REACH)
			.sort((a, b) => far(a.at, at) - far(b.at, at) || a.at[0] - b.at[0]);
		const out: Letter[] = [];
		const put = (spot: Pt | null, to: Pt) => {
			if (!spot || out.length >= MOST || out.some((o) => far(o.at, spot) < APART)) return;
			const turn = Math.atan2(to[0] - spot[0], -(to[1] - spot[1]));
			out.push({ of, at: spot, heading: (turn + Math.PI * 2) % (Math.PI * 2) });
			ground.props.push({ x: spot[0], z: spot[1], r: 0.7 });
		};
		for (const s of near) {
			if (out.length >= MOST) break;
			if (out.every((o) => far(o.at, s.at) >= APART)) put(roomAt(ground, s.at, ROUND), s.to);
		}
		// No stairs on the map: as near to the station as there is pavement.
		if (!out.length) put(roomAt(ground, at, 25), at);
		return out;
	});
}
