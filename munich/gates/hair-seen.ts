// Hair as a camera sees it from behind, without a graphics card: triangles into a small picture,
// each card with its painted lock (look/strand-paint.ts) and cut where that lock ends. For the gate
// that counts bright specks and measures how rough an outline is. What is left out: the shine
// along the strands, and all the paint of the older hair, which makes that one calmer than it is.
import type { Level } from '../engine/people/look/strand-paint';
import {
	ALL_SHEETS,
	COMBS,
	KNOTS,
	LIE,
	LIES,
	SHEET,
	SKIN_OF,
	strandAt
} from '../engine/people/measured/hair-comb';
import { STRAND } from '../engine/people/measured/hair-grow';
import { CARD, GROUND, LOCKS } from '../engine/people/measured/hair-locks';
import { MARKS, PAINT } from '../engine/people/models/paint';
import type { Shape, V3 } from '../engine/people/models/shape';

type Corner = Shape['corners'][number];
/** Light and how much hair covers it, point by point; `size` is metres a point. */
export type Seen = {
	wide: number;
	tall: number;
	size: number;
	light: Float32Array;
	full: Float32Array;
};

/** What one sees, in metres: from one shoulder to the other, from the collar to above the crown. */
const FRAME = { side: 0.15, low: 1.5, high: 1.86 } as const;
/** Samples of one point across and along, as a graphics card smooths edges. */
const FINE = 2;
const smooth = (from: number, to: number, v: number) => {
	const t = Math.min(Math.max((v - from) / (to - from), 0), 1);
	return t * t * (3 - 2 * t);
};
const codeOf = (c: Corner) => Math.round((c.mark ?? 0) * MARKS);

/** One of the four numbers of a painted lock, between its points. */
function painted(levels: readonly Level[], lock: number, level: number, u: number, v: number) {
	const l = levels[Math.min(Math.max(Math.round(level), 0), levels.length - 1)]!;
	const [x, y] = [u * l.width - 0.5, v * l.height - 0.5];
	const [fx, fy] = [x - Math.floor(x), y - Math.floor(y)];
	const from = lock * l.width * l.height;
	const out = [0, 0, 0];
	for (const [dx, dy, much] of [
		[0, 0, (1 - fx) * (1 - fy)],
		[1, 0, fx * (1 - fy)],
		[0, 1, (1 - fx) * fy],
		[1, 1, fx * fy]
	] as const) {
		const [i, k] = [Math.floor(x) + dx, Math.floor(y) + dy];
		const at = (((k % l.height) + l.height) % l.height) * l.width;
		const o = (from + at + (((i % l.width) + l.width) % l.width)) * 4;
		for (let c = 0; c < 3; c++) out[c]! += (l.data[o + c]! / 255) * much;
	}
	return out as unknown as V3;
}

/** How light a place of hair is that says of itself so much: as strandTone() in look/cards.glsl.ts. */
const toneOf = ([, tone, high]: V3) => 2 * tone * (0.78 + 0.28 * smooth(0.1, 0.8, high));

/** Light of an open sky with the sun behind one's left shoulder. */
const litBy = ([x, y, z]: V3) => {
	const far = Math.hypot(x, y, z) || 1;
	return 0.5 + (0.22 * y) / far + 0.4 * Math.max((-0.35 * x + 0.5 * y + 0.79 * z) / far, 0);
};

/** Where on the picture of the ground a place of a closed skin lies: as skinAt() in look/ground.glsl.ts. */
function onSkin(what: number, id: number, p: V3, side: number): readonly [number, number] {
	const [x, y, z] = p;
	const at = (turn: number, along: number, shorter = 1) =>
		[turn * 19, (along * shorter) / GROUND.tall] as const;
	if (what === SKIN_OF.knot) return at(Math.atan2(x, y - KNOTS[id]!.y) / 6.28, z);
	if (what === SKIN_OF.sheet) {
		const { columns, reach } = ALL_SHEETS[Math.floor((id % SHEET.wavy) / SHEET.kind)]!;
		const turn = -reach + (((id % SHEET.kind) + side) * 2 * reach) / columns;
		return at(turn, 1.765 - y + Math.hypot(x, Math.max(z - 0.045, 0)));
	}
	const lies = Math.floor(id / LIE);
	const [turn, along] = strandAt(COMBS[id % LIE]!, p);
	return at(turn, along, lies === LIES.short || lies === LIES.perm ? 1.8 : 1);
}

/** One triangle, ready to be asked for any of its places. */
type Face = { at: V3[]; corners: Corner[]; look: (part: V3) => number | null };

/** What a triangle says at a place, given by the shares of its three corners: its light, or nothing. */
function lookOf(three: Corner[], levels: readonly Level[] | null, size: number): Face['look'] {
	const mixed = (part: V3, of: (c: Corner) => number) =>
		part[0] * of(three[0]!) + part[1] * of(three[1]!) + part[2] * of(three[2]!);
	const plain = (part: V3) => {
		const n = [0, 1, 2].map((k) => mixed(part, (c) => c.n[k]!)) as unknown as V3;
		return litBy(n) * (0.5 + 0.5 * mixed(part, (c) => c.shade));
	};
	if (!levels) return plain;
	const code = codeOf(three[0]!);
	const full = (part: V3) => mixed(part, (c) => c.told![1]);
	const sideOf = (c: Corner) => Math.floor(Math.round(c.told![0] * 127) / 64);
	if (Math.floor(code / STRAND.under) % 2 === 1) {
		const level = Math.log2((size / GROUND.wide) * levels[0]!.width);
		const what = Math.floor(code / STRAND.width) % 4;
		const least = what === SKIN_OF.sheet ? 0.31 : 0.12;
		return (part) => {
			if (full(part) < least) return null;
			const p = [0, 1, 2].map((k) => mixed(part, (c) => c.p[k]!)) as unknown as V3;
			const [u, v] = onSkin(what, Math.floor(code / STRAND.id), p, mixed(part, sideOf));
			return plain(part) * toneOf(painted(levels, LOCKS.indexOf('ground'), level, u, v));
		};
	}
	const lock = Math.floor(code / CARD.lock) % LOCKS.length;
	const uv = three.map((c) => [sideOf(c) * levels[0]!.width, c.told![1] * levels[0]!.height]);
	const area = (p: readonly (readonly number[])[]) =>
		Math.abs(
			(p[1]![0]! - p[0]![0]!) * (p[2]![1]! - p[0]![1]!) -
				(p[2]![0]! - p[0]![0]!) * (p[1]![1]! - p[0]![1]!)
		);
	const dense = Math.sqrt(area(uv) / Math.max(area(three.map(({ p }) => p)), 1e-9));
	const level = Math.log2(Math.max(dense * size * 0.8, 1));
	return (part) => {
		const own = painted(levels, lock, level, mixed(part, sideOf), full(part));
		// It comes out from between the others hair by hair.
		const out = smooth(0, 0.3, full(part) * (lock < 4 ? 2.4 : 1) + 0.55 * (own[2] - 0.5));
		return own[0] * out < 0.5 ? null : plain(part) * toneOf(own);
	};
}

/** Lays one triangle over what is there, where it is nearer to whoever stands behind. */
function lay(face: Face, light: Float32Array, depth: Float32Array, wide: number, tall: number) {
	const [a, b, c] = face.at as [V3, V3, V3];
	const all = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
	if (Math.abs(all) < 1e-9) return;
	const range = (k: 0 | 1, most: number) => [
		Math.max(Math.ceil(Math.min(a[k], b[k], c[k]) - 0.5), 0),
		Math.min(Math.floor(Math.max(a[k], b[k], c[k]) - 0.5), most - 1)
	];
	const [[left, right], [top, low]] = [range(0, wide), range(1, tall)] as [number[], number[]];
	for (let y = top!; y <= low!; y++)
		for (let x = left!; x <= right!; x++) {
			const [px, py] = [x + 0.5, y + 0.5];
			const s = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / all;
			const t = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / all;
			if (s < 0 || t < 0 || s + t > 1) continue;
			const z = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]);
			const o = y * wide + x;
			if (z <= depth[o]!) continue;
			const own = face.look([1 - s - t, s, t]);
			if (own === null) continue;
			depth[o] = z;
			light[o] = own;
		}
}

/** The hair of a shape from straight behind, `size` metres a point; `levels` if it is of cards. */
export function seenFromBehind(hair: Shape, size: number, levels: readonly Level[] | null): Seen {
	const step = size / FINE;
	const wide = Math.round((FRAME.side * 2) / size) * FINE;
	const tall = Math.round((FRAME.high - FRAME.low) / size) * FINE;
	const light = new Float32Array(wide * tall);
	const depth = new Float32Array(wide * tall).fill(-1);
	const corners = hair.corners.filter((c) => c.paint === PAINT.hair);
	for (let i = 0; i < corners.length; i += 3) {
		const three = corners.slice(i, i + 3);
		const at = three.map(
			({ p: [x, y, z] }): V3 => [(x + FRAME.side) / step, (FRAME.high - y) / step, z]
		);
		lay({ at, corners: three, look: lookOf(three, levels, size) }, light, depth, wide, tall);
	}
	const seen: Seen = {
		...{ wide: wide / FINE, tall: tall / FINE, size },
		light: new Float32Array((wide * tall) / FINE ** 2),
		full: new Float32Array((wide * tall) / FINE ** 2)
	};
	for (let y = 0; y < tall; y++)
		for (let x = 0; x < wide; x++) {
			const [from, to] = [y * wide + x, Math.floor(y / FINE) * seen.wide + Math.floor(x / FINE)];
			if (depth[from]! <= -1) continue;
			seen.full[to]! += 1 / FINE ** 2;
			seen.light[to]! += light[from]!;
		}
	for (let i = 0; i < seen.full.length; i++)
		seen.light[i]! /= Math.max(seen.full[i]!, 1e-6) * FINE ** 2;
	return seen;
}

/** Shares of all points of hair that are a fifth lighter, or darker, than the hair round about. */
export function specksOf({ wide, tall, light, full }: Seen): { bright: number; dark: number } {
	let [bright, dark, all] = [0, 0, 0];
	for (let y = 2; y < tall - 2; y++)
		for (let x = 2; x < wide - 2; x++) {
			if (full[y * wide + x]! < 1) continue;
			const near: number[] = [];
			for (let k = -2; k <= 2; k++)
				for (let i = -2; i <= 2; i++) {
					const o = (y + k) * wide + x + i;
					if (full[o]! >= 1) near.push(light[o]!);
				}
			if (near.length < 20) continue;
			const middle = near.sort((a, b) => a - b)[near.length >> 1]!;
			const own = light[y * wide + x]!;
			all++;
			if (own > middle * 1.2) bright++;
			if (own < middle / 1.2) dark++;
		}
	return { bright: bright / all, dark: dark / all };
}

/** Metres by which a line of places, given in points, leaves a smooth one of two centimetres and a half. */
function rough(line: readonly number[], size: number): number {
	const half = Math.max(Math.round(0.012 / size), 1);
	let sum = 0;
	for (let i = half; i < line.length - half; i++) {
		const round = line.slice(i - half, i + half + 1);
		sum += Math.abs(line[i]! - round.reduce((a, b) => a + b, 0) / round.length);
	}
	return (sum / Math.max(line.length - 2 * half, 1)) * size;
}

/** How rough both sides are from the crown down to the ears, and the line at which it ends on the neck. */
export function roughOf({ wide, tall, size, full }: Seen): { sides: number; nape: number } {
	const is = (x: number, y: number) => full[y * wide + x]! > 0.5;
	const across = Array.from({ length: wide }, (_, x) => x);
	const rows = Array.from({ length: tall }, (_, y) => across.filter((x) => is(x, y)))
		.filter((row) => row.length > 0)
		.slice(Math.round(0.025 / size), Math.round(0.12 / size));
	const middle = across.filter((x) => Math.abs((x + 0.5) * size - FRAME.side) < 0.04);
	const lows = middle.map((x) => {
		let y = tall - 1;
		while (y > 0 && !is(x, y)) y--;
		return y;
	});
	const [left, right] = [rows.map((r) => r[0]!), rows.map((r) => r.at(-1)!)];
	return { sides: (rough(left, size) + rough(right, size)) / 2, nape: rough(lows, size) };
}

/** How broad the hair is so many metres below its top, as a share of the broadest on the skull. */
export function roundOf({ wide, tall, size, full }: Seen, below: number): number {
	const breadths = Array.from({ length: tall }, (_, y) => {
		const row = full.subarray(y * wide, (y + 1) * wide);
		const first = row.findIndex((v) => v > 0.5);
		return first < 0 ? 0 : row.findLastIndex((v) => v > 0.5) - first + 1;
	}).filter((v) => v > 0);
	const skull = breadths.slice(0, Math.round(0.12 / size));
	return breadths[Math.round(below / size)]! / Math.max(...skull);
}
