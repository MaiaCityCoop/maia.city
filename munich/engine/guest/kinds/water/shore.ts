// The lake as whoever gets in and out of boats needs it: the planks of the jetties, where the
// water begins, and the places at the bank where a boat can lie beside a path.
import type { Pt } from '../../../../city/geo';
import { groundAt, HIRE, isWater, LEVEL, pathNear, SHORE, toBank } from '../../../lake/place';
import type { Indoors } from '../../../move/space';
import { made } from '../../../render/queue';

/** Metres from the middle line of the nearest jetty. */
function toPier(x: number, z: number): number {
	let best = Infinity;
	for (const pier of HIRE.piers)
		for (let i = 1; i < pier.length; i++) {
			const [a, b] = [pier[i - 1]!, pier[i]!];
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
			const k = Math.min(Math.max(t, 0), 1);
			best = Math.min(best, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k));
		}
	return best;
}

/** Beyond this the jetties do not matter. */
const [HX, HZ] = HIRE.piers[0]![1]!;
const close = (x: number, z: number) => Math.abs(x - HX) < 40 && Math.abs(z - HZ) < 40;

/**
 * How far the bank is, kept for every metre of the lake that somebody has rowed over: a boat asks
 * twenty times a second at five places of its hull.
 */
const [X0, Z0] = [0, 1].map((k) => Math.floor(Math.min(...SHORE.map((p) => p[k]!))) - 4) as Pt;
const [X1, Z1] = [0, 1].map((k) => Math.ceil(Math.max(...SHORE.map((p) => p[k]!))) + 4) as Pt;
const ACROSS = X1 - X0 + 1;
const kept = new Float32Array(ACROSS * (Z1 - Z0 + 1)).fill(Number.NaN);

function corner(u: number, v: number): number {
	const k = v * ACROSS + u;
	if (Number.isNaN(kept[k]!)) kept[k] = -toBank(u + X0, v + Z0);
	return kept[k]!;
}

function open(x: number, z: number): number {
	if (x < X0 || z < Z0 || x >= X1 || z >= Z1) return -toBank(x, z);
	const [u, v] = [Math.floor(x - X0), Math.floor(z - Z0)];
	const [s, t] = [x - X0 - u, z - Z0 - v];
	const near = corner(u, v) * (1 - s) + corner(u + 1, v) * s;
	return near * (1 - t) + (corner(u, v + 1) * (1 - s) + corner(u + 1, v + 1) * s) * t;
}

/** Metres of open water around a place; negative on land and on a jetty. */
export const clearance = (x: number, z: number): number =>
	close(x, z) ? Math.min(open(x, z), toPier(x, z) - HIRE.width / 2) : open(x, z);

/** Whether there are planks here. They have square ends: the map's line ends at the last board. */
export const onPier = (x: number, z: number): boolean =>
	close(x, z) && toPier(x, z) < HIRE.width / 2 - 0.02;

/** Water, or the edge of it, which a step out of a rocking boat could miss. */
export const wet = (x: number, _y: number, z: number): boolean =>
	toBank(x, z) < 0.15 && !onPier(x, z);

/** The way from the land over the planks to a place beside them. */
export function overPier(x: number, z: number): { x: number; z: number }[] {
	const far = (p: readonly Pt[]) => Math.min(...p.map(([u, v]) => Math.hypot(u - x, v - z)));
	const pier = [...HIRE.piers].sort((a, b) => far(a) - far(b))[0]!;
	const land = toBank(...pier[0]!) > 0 ? pier : [...pier].reverse();
	const [[ax, az], [bx, bz], [cx, cz]] = land as [Pt, Pt, Pt];
	const t = ((x - bx) * (cx - bx) + (z - bz) * (cz - bz)) / ((cx - bx) ** 2 + (cz - bz) ** 2);
	const k = Math.min(Math.max(t, 0), 1);
	const beside = { x: bx + (cx - bx) * k, z: bz + (cz - bz) * k };
	return [{ x: ax, z: az }, { x: bx, z: bz }, beside, { x, z }];
}

/** The planks as a floor, and the water as a place where nobody walks. */
export const jetty: Indoors = {
	floor: (x, y, z) => (onPier(x, z) && y > LEVEL + HIRE.deck - 0.05 ? LEVEL + HIRE.deck : null),
	// Over the water one may fly, but not walk, and under the planks nobody stands.
	free: (x, y, z) =>
		onPier(x, z) ? y > LEVEL + HIRE.deck - 0.6 : y < LEVEL + 1.1 && isWater(x, z) ? false : null,
	ceiling: () => null
};

/** Where a boat can lie so that one can get out: its middle, and the way its bow points. */
export type Landing = {
	name: string;
	x: number;
	z: number;
	yaw: number;
	/** Where it is before it is brought in, looking the same way. */
	fromX: number;
	fromZ: number;
	/** Whether it lies along the bank; at the jetty it lies with one end to the planks. */
	along: boolean;
};

/** Metres between two landings at the bank. */
const APART = 50;

/** Places at the bank where a path comes close to the water and the edge is low. */
export const banks = (wide: number): Landing[] => made(banking(wide));
/** The same in pieces. */
export function* banking(wide: number): Generator<void, Landing[]> {
	const out: Landing[] = [];
	const n = SHORE.length;
	for (let i = 0; i < n; i += 4) {
		if (i % 80 === 76) yield;
		const p = SHORE[i]!;
		const [a, b] = [SHORE[(i + n - 3) % n]!, SHORE[(i + 3) % n]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		// The bank has to run straight for the length of a boat.
		const bend = Math.abs((p[0] - a[0]) * uz - (p[1] - a[1]) * ux);
		if (bend > 0.32 || out.some((o) => Math.hypot(o.x - p[0], o.z - p[1]) < APART)) continue;
		const inland = toBank(p[0] + uz * 1.5, p[1] - ux * 1.5) > 0 ? 1 : -1;
		const [nx, nz] = [uz * inland, -ux * inland];
		const at = (d: number): Pt => [p[0] - nx * d, p[1] - nz * d];
		const lies = lying(at, [ux, uz], wide);
		if (lies === null) continue;
		const [shoreX, shoreZ] = at(-0.7);
		const { off, path } = pathNear(shoreX, shoreZ);
		if (off > 9 || path.name === 'Isarring' || /trunk|primary/.test(path.kind)) continue;
		if (isWater(shoreX, shoreZ) || groundAt(shoreX, shoreZ) > LEVEL + 0.7) continue;
		const [[x, z], [fromX, fromZ]] = [at(lies), at(lies + 4.5)];
		if (clearance(fromX, fromZ) < 3.4 || Math.hypot(x - HX, z - HZ) < 60) continue;
		const name = path.name || 'the bank';
		out.push({ name, x, z, yaw: Math.atan2(ux, -uz), fromX, fromZ, along: true });
	}
	return out;
}

/** Metres from the bank at which a whole boat floats alongside, or null. */
function lying(at: (d: number) => Pt, [ux, uz]: Pt, wide: number): number | null {
	for (let d = wide + 0.1; d < wide + 0.6; d += 0.1) {
		const [x, z] = at(d);
		if ([-1.7, -0.85, 0, 0.85, 1.7].every((k) => clearance(x + ux * k, z + uz * k) > wide + 0.04))
			return d;
	}
	return null;
}

/** The landings at the jetty: one end of the boat to the planks or the quay. */
export const berth = (b: { x: number; z: number; yaw: number }, stern: boolean): Landing => {
	const way = stern ? 1 : -1;
	const [sin, cos] = [Math.sin(b.yaw) * way, Math.cos(b.yaw) * way];
	return {
		...{ name: 'the boat hire', x: b.x, z: b.z, yaw: b.yaw, along: false },
		...{ fromX: b.x + sin * 5.2, fromZ: b.z - cos * 5.2 }
	};
};
