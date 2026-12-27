// Where the boats of the hire lie: rowing boats at the two piers, sterns to the planks, and a long
// row of pedal boats along the quay south of the hut, noses to the bank, as the photographs show
// them. Which boat is out on the lake is decided by lake/fleet.ts; its berth is empty meanwhile.
import { chance } from '../../../people/random';
import { HIRE, SHORE, toBank } from '../../../lake/place';
import { BOW, STERN } from '../model/lines';
import { LENGTH } from '../model/pedalboat';
import { ROWERS, type Kind, PLASTIC } from './boats';

export type Berth = {
	kind: Kind;
	x: number;
	z: number;
	/** Where its bow points: 0 north, a quarter turn east. */
	yaw: number;
	/** The boat that belongs here. */
	no: number;
	/** Where its ropes are made fast, and whether at the stern or at the bow. */
	ties: [number, number, number][];
	stern: boolean;
};

const EDGE = HIRE.width / 2;
/** Air between a stern and the planks. */
const GAP = 0.22;

/** The end of a pier's middle line nearest to a place, and the way out from it. */
function pierSide(x: number, z: number): { px: number; pz: number } {
	let best = { px: 0, pz: 0 };
	let least = 1e9;
	for (const pier of HIRE.piers)
		for (let i = 0; i + 1 < pier.length; i++) {
			const [a, b] = [pier[i]!, pier[i + 1]!];
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const t = Math.min(Math.max(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0), 1);
			const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
			if (d < least) [least, best] = [d, { px: a[0] + dx * t, pz: a[1] + dz * t }];
		}
	return best;
}

function atPiers(): Berth[] {
	return HIRE.moorings.map((m, i) => {
		const { px, pz } = pierSide(m.x, m.z);
		const d = Math.hypot(m.x - px, m.z - pz);
		const [ox, oz] = [(m.x - px) / d, (m.z - pz) / d];
		const off = EDGE + GAP - (STERN - 0.07);
		const [x, z] = [px + ox * off, pz + oz * off];
		const own = chance(i, 71) - 0.5;
		const foot = (side: number): [number, number, number] => [
			px + ox * (EDGE - 0.12) - oz * side,
			HIRE.deck + 0.05,
			pz + oz * (EDGE - 0.12) + ox * side
		];
		return {
			kind: 'row',
			x: x - oz * own * 0.1,
			z: z + ox * own * 0.1,
			yaw: Math.atan2(ox, -oz) + own * 0.07,
			no: ROWERS[i % ROWERS.length]!,
			ties: [foot(0.62), foot(-0.62)],
			stern: true
		};
	});
}

/** The quay: the bank from the southern pier to the first trees, walked in equal steps. */
export function quay(
	step: number,
	long: number
): { x: number; z: number; nx: number; nz: number }[] {
	const from = HIRE.piers[1]!.at(-1)!;
	let k = 0;
	SHORE.forEach((p, i) => {
		if (
			Math.hypot(p[0] - from[0], p[1] - from[1]) <
			Math.hypot(SHORE[k]![0] - from[0], SHORE[k]![1] - from[1])
		)
			k = i;
	});
	const n = SHORE.length;
	// The way south is the one on which z grows.
	const way = SHORE[(k + 8) % n]![1] > SHORE[(k - 8 + n) % n]![1] ? 1 : -1;
	const out: { x: number; z: number; nx: number; nz: number }[] = [];
	let [left, gone, i] = [0, 0, k];
	while (gone < long) {
		const [a, b] = [SHORE[i]!, SHORE[(i + way + n) % n]!];
		const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
		const [ux, uz] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
		let at = left;
		for (; at < d; at += step) {
			const [x, z] = [a[0] + ux * at, a[1] + uz * at];
			const land = toBank(x + uz * 0.6, z - ux * 0.6) > toBank(x - uz * 0.6, z + ux * 0.6) ? 1 : -1;
			out.push({ x, z, nx: uz * land, nz: -ux * land });
		}
		left = at - d;
		gone += d;
		i = (i + way + n) % n;
	}
	return out;
}

/** A smoothed way inland, or every kink of the bank would turn a boat. */
function inland(list: { nx: number; nz: number }[], i: number): [number, number] {
	let [x, z] = [0, 0];
	for (let k = -3; k <= 3; k++) {
		const p = list[Math.min(Math.max(i + k, 0), list.length - 1)]!;
		x += p.nx;
		z += p.nz;
	}
	const d = Math.hypot(x, z);
	return [x / d, z / d];
}

function atQuay(taken: readonly Berth[]): Berth[] {
	const out: Berth[] = [];
	const spots = quay(0.5, 62);
	let next = 0;
	for (let i = 0; i < spots.length && out.length < PLASTIC.length + 3; i++) {
		if (i < next) continue;
		const s = spots[i]!;
		const [nx, nz] = inland(spots, i);
		const first = out.length < 3;
		const long = first ? BOW + 0.32 : LENGTH / 2 + 0.12;
		const [x, z] = [s.x - nx * (long + 0.12), s.z - nz * (long + 0.12)];
		const mid = pierSide(x + nx, z + nz);
		if (Math.hypot(mid.px - x - nx, mid.pz - z - nz) < EDGE + 1.7) continue;
		if (toBank(x, z) > -1.2 || taken.some((b) => Math.hypot(b.x - x, b.z - z) < 3.9)) continue;
		// Bow, middle and stern each need their width, or boats in a bay would lie in each other.
		const near = (b: Berth) =>
			[-1.5, 0, 1.5].some(
				(l) =>
					Math.hypot(
						b.x + Math.sin(b.yaw) * l - x - nx * l,
						b.z - Math.cos(b.yaw) * l - z - nz * l
					) < 1.72
			);
		if (out.some(near)) continue;
		const own = chance(i, 73) - 0.5;
		const tie: [number, number, number] = [s.x + nx * 0.16, 0.3, s.z + nz * 0.16];
		out.push({
			kind: first ? 'row' : 'pedal',
			...{ x, z, yaw: Math.atan2(nx, -nz) + own * 0.09 },
			no: first ? [8, 2, 11][out.length]! : out.length - 3,
			ties: [tie],
			stern: false
		});
		next = i + 3;
	}
	return out;
}

const piers = atPiers();
export const BERTHS: readonly Berth[] = [...piers, ...atQuay(piers)];
