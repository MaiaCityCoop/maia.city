// The canvas a hall has to fit into, as tents/tent.ts draws it, the cloth hung under it, and the
// way from a hall's own metres to the field's and the city's and back.
import { SETBACK, type Tent, toCity, toField, TURN } from '../site';
import type { Look } from './looks';
import { BAY, type Door, GALLERY, LINING, NAVE, type Pt, SAG } from './measure';

/** Corners of the cut through the canvas from the ridge to the eaves; at the nave's edge a step. */
export function hullCut(t: Tent): Pt[] {
	const [w, n] = [t.wide / 2, (t.wide / 2) * NAVE];
	return [
		[0, t.ridge],
		[n * 0.45, t.ridge - 1.35],
		[n, t.ridge - 4.1],
		[n, t.ridge - 5.1],
		[w * 0.76, t.eaves + 1.15],
		[w, t.eaves]
	];
}

/** Height of the canvas over a place, where it sags most. */
export function hullAt(t: Tent, x: number): number {
	const cut = hullCut(t);
	const u = Math.min(Math.abs(x), t.wide / 2);
	for (let i = 1; i < cut.length; i++) {
		const [[x0, y0], [x1, y1]] = [cut[i - 1]!, cut[i]!];
		if (u > x1 || x1 - x0 < 1e-6) continue;
		return y0 + ((y1 - y0) * (u - x0)) / (x1 - x0) - SAG;
	}
	return t.eaves - SAG;
}

/** Room between the canvas and what one sees from below: rafters in the nave, laths beside it. */
const RAFTERS = { nave: 0.4, aisle: 0.16 } as const;
/** Height of the ceiling over a place. */
export function ceilingAt(t: Tent, look: Pick<Look, 'drop'>, x: number): number {
	const nave = Math.abs(x) < (t.wide / 2) * NAVE;
	const top = t.ridge - SAG - RAFTERS.nave - look.drop;
	return Math.min(hullAt(t, x) - (nave ? RAFTERS.nave : RAFTERS.aisle), top);
}
/** How high one can reach over a floor before the cloth. */
export const roomOver = (t: Tent, look: Pick<Look, 'drop'>, x: number, y: number): number =>
	ceilingAt(t, look, x) - y;

/** z of the ribs, where tents/tent.ts has its own. */
export function ribsOf(t: Tent): number[] {
	const bays = Math.round(t.deep / BAY);
	return Array.from({ length: bays + 1 }, (_, k) => (-k * t.deep) / bays);
}

/** The three doors in the front, where tents/tent.ts cuts them. */
export function doorsOf(t: Tent): Door[] {
	const half = (t.wide / 2) * NAVE + 0.8;
	return [
		{ x: 0, wide: 6.4, high: 4.7 },
		{ x: -half * 0.68, wide: 3, high: 3.6 },
		{ x: half * 0.68, wide: 3, high: 3.6 }
	];
}

/** From a hall's metres to the field's, and back. */
export const toHallField = (t: Tent, x: number, z: number): Pt => [
	t.side * (SETBACK - z),
	t.b + t.side * x
];
export const ofField = (t: Tent, a: number, b: number): Pt => [
	t.side * (b - t.b),
	SETBACK - t.side * a
];
/** From a hall's metres to the city's, and back. */
export const hallToCity = (t: Tent, x: number, z: number): Pt => toCity(...toHallField(t, x, z));
export const cityToHall = (t: Tent, x: number, z: number): Pt => ofField(t, ...toField(x, z));
/** `rotation.y` in the hall's metres as the city's heading: 0 looks north, a quarter turn east. */
export function headingOf(t: Tent, face: number): number {
	const [dx, dz] = [Math.sin(face), Math.cos(face)];
	const [da, db] = [-t.side * dz, t.side * dx];
	return Math.atan2(da, -db) + TURN;
}

/** Least room over the balcony's boards at the outer wall. */
export const lowest = (t: Tent, look: Pick<Look, 'drop'>): number =>
	roomOver(t, look, t.wide / 2 - LINING, GALLERY.y);
