// What the ground of the field is made of, as one small picture seen from above: how far each spot
// is from asphalt, from gravel and from the paths of the hill, and how much grass is left.
import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { CHEEK } from '../hill/stairs';
import { SHEET } from '../look/light';
import {
	BOOTHS,
	HALL,
	inTent,
	LANES,
	offField,
	RIDES,
	STAIRS,
	TENTS,
	toField,
	toLane
} from '../site';
import { atWiesn, onHill } from '../seam';
import type { Pt } from '../../../city/geo';

const [W, H] = [560, 960];
/** Metres that fit in the picture on both sides of an edge. */
const NEAR = 12;

/** The paths round the hall, as they are on the map: a loop and the ways to its two ends. */
export const PATHS: readonly { line: readonly Pt[]; wide: number }[] = [
	{
		wide: 3.2,
		line: [
			[-184, -9],
			[-187, -40],
			[-186, -62],
			[-178, -92],
			[-196, -124],
			[-204, -132]
		]
	},
	{
		wide: 3.2,
		line: [
			[-184, 9],
			[-187, 40],
			[-186, 62],
			[-181, 92],
			[-196, 118],
			[-205, 128]
		]
	},
	{
		wide: 4,
		line: [
			[-236, -100],
			[-235, -40],
			[-236, 0],
			[-235, 40],
			[-234, 96]
		]
	}
];

/** Metres from a point to a line of corners. */
export function toPath(line: readonly Pt[], a: number, b: number): number {
	let least = Infinity;
	for (let i = 1; i < line.length; i++)
		least = Math.min(least, toLane({ name: '', from: line[i - 1]!, to: line[i]!, wide: 0 }, a, b));
	return least;
}

/** Metres to the edge of a box, negative inside. */
const toBox = (da: number, db: number, ha: number, hb: number): number => {
	const [u, v] = [Math.abs(da) - ha, Math.abs(db) - hb];
	return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
};

/** Metres to the nearest asphalt, negative on it. */
export const toTar = (a: number, b: number): number =>
	LANES.reduce((least, lane) => Math.min(least, toLane(lane, a, b) - lane.wide / 2), 99);

/** Metres to the paved court and the paths on the hill, negative on them. */
export function toStone(a: number, b: number): number {
	// Gravel round her stone and on to the hall behind; before the wings the lawn begins at the wall.
	const court = toBox(a + 202, b, 22.5, 11);
	const stairs = toBox(a - (STAIRS.from + STAIRS.to) / 2, b, 16, STAIRS.half + CHEEK);
	const hall = toBox(a - HALL.a, b, HALL.deep / 2 + 0.5, HALL.wide / 2 + 0.5);
	const ways = PATHS.map(({ line, wide }) => toPath(line, a, b) - wide / 2);
	return Math.min(court, stairs, hall, ...ways);
}

/** Metres to the gravel on which tents, booths and rides stand. */
function toPad(a: number, b: number): number {
	let least = 99;
	for (const t of TENTS)
		least = Math.min(
			least,
			toBox(a - t.side * (21.5 + t.deep / 2), b - t.b, t.deep / 2 + 7, t.wide / 2 + 9)
		);
	for (const r of RIDES)
		least = Math.min(least, toBox(a - r.a, b - r.b, r.half[0] + 4, r.half[1] + 4));
	return least;
}

/** Whether no blade of the meadow may grow here: the field, the court, the stairs. */
export const isBare = (a: number, b: number): boolean =>
	onHill(a, b) && offField(a, b) > 1.5 ? toStone(a, b) < 0.25 : offField(a, b) < 1.5;

/** The same for a place of the city: field, court and paths, but not the lawn of the slope. */
export const bareAt = (x: number, z: number): boolean => atWiesn(x, z) && isBare(...toField(x, z));

const byte = (metres: number) =>
	Math.round(Math.min(Math.max(0.5 - metres / (2 * NEAR), 0), 1) * 255);

/** Drawn a few rows at a time, for it takes longer than a frame. */
export function* groundMap(): Generator<void, DataTexture> {
	const out = new Uint8Array(W * H * 4);
	for (let j = 0; j < H; j++) {
		if (j % 5 === 4) yield;
		for (let i = 0; i < W; i++) {
			const a = SHEET.a + ((i + 0.5) / W) * SHEET.wide;
			const b = SHEET.b + ((j + 0.5) / H) * SHEET.long;
			const off = offField(a, b);
			if (off > 40 && !onHill(a, b, -20)) continue;
			const hill = a < -120 && off > -4;
			out.set(
				[byte(toTar(a, b)), byte(toPad(a, b)), byte(off), hill ? byte(toStone(a, b)) : 0],
				(j * W + i) * 4
			);
		}
	}
	const map = new DataTexture(out, W, H, RGBAFormat, UnsignedByteType);
	map.minFilter = map.magFilter = LinearFilter;
	map.needsUpdate = true;
	return map;
}
export const MAP_NEAR = NEAR;

/** Whether the ground is free for somebody on foot while the fair stands. */
export function open(a: number, b: number, room = 0.5): boolean {
	if (offField(a, b) > -4) return false;
	if (TENTS.some((t) => inTent(t, a, b, room))) return false;
	if (
		RIDES.some((r) => Math.abs(a - r.a) < r.half[0] + room && Math.abs(b - r.b) < r.half[1] + room)
	)
		return false;
	return !BOOTHS.some((s) => {
		const [c, d] = [Math.cos(s.turn), Math.sin(s.turn)];
		const out = (a - s.a) * c + (b - s.b) * d;
		const along = -(a - s.a) * d + (b - s.b) * c;
		return out < 0.6 + room && out > -4 - room && Math.abs(along) < s.long / 2 + room;
	});
}
