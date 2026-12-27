// What is behind the lips of a measured head: a dark hollow that goes along with the jaw, and the
// upper row of teeth, which shows when somebody speaks.
import { FACE_MARK, MARKS, PAINT } from '../models/paint';
import { type Hold, type Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import type { Skin } from './contract';
import { curve, edges, pointOf } from './rims';

const OWN: Hold = [B.head, 0, 0];
/** Skin of the lower face says by its second number how far it goes along with the jaw: 1 is this. */
export const JAW_SHARE = 0.32;
/** Half the breadth of a row of teeth, and how far it reaches below the line between the lips. */
const TEETH = { half: 0.0215, below: 0.0032, above: 0.0045 };

type Put = { p: V3; n: V3; shade: number; told: readonly [number, number] };

/** Lips at rest touch: the two rims of the skin come together on one line, corners and all. */
export function sealed(skin: Skin, close: boolean): void {
	const rim = [...new Set(edges(skin, (i) => skin.fields.lip[i]! > 0.3).flat())];
	const isLow = (i: number) => skin.fields.jaw[i]! > 0.45;
	const line = (low: boolean, k: number) =>
		curve(
			rim
				.filter((i) => isLow(i) === low)
				.map((i) => [Math.abs(skin.points[i * 3]!), skin.points[i * 3 + k]!] as const)
		);
	// Only the line itself is told a full 1: from afar the shader draws it by that.
	for (const [i, lip] of skin.fields.lip.entries()) skin.fields.lip[i] = Math.min(lip, 0.86);
	const [upY, lowY, upZ, lowZ] = [line(false, 1), line(true, 1), line(false, 2), line(true, 2)];
	for (const i of rim) {
		const x = Math.abs(skin.points[i * 3]!);
		// The lower lip lies a hair behind the upper one, so that neither cuts the other.
		skin.points[i * 3 + 1] = (upY(x) + lowY(x)) / 2 + (isLow(i) ? 0.0002 : -0.0002);
		skin.points[i * 3 + 2] = (upZ(x) + lowZ(x)) / 2;
		// Its line is dark in the middle and runs out to the corners, where the skin is no lip any more.
		const out = Math.min(Math.max((x - 0.017) / 0.009, 0), 1);
		skin.fields.shade[i] = 0.3 + 0.14 * out;
		skin.fields.lip[i] = 1 - 0.45 * out;
	}
	if (close) corners(skin, lowY);
}

/**
 * At its ends the lower lip looks up into the sky, and would shine there as a pale wedge. In the
 * coarser nets the same red would run down a long triangle to the chin.
 */
function corners({ points, normals, fields }: Skin, lineOf: (x: number) => number): void {
	for (const [i, lip] of fields.lip.entries()) {
		const x = Math.abs(points[i * 3]!);
		const out = Math.min(Math.max((x - 0.0145) / 0.004, 0), 1);
		if (lip < 0.2 || !out || normals[i * 3 + 1]! < 0) continue;
		const under = lineOf(x) - points[i * 3 + 1]!;
		if (under < -0.001 || under > 0.007) continue;
		const [nx, ny, nz] = normals.subarray(i * 3, i * 3 + 3);
		normals.set(unit([nx!, ny! * (1 - 1.2 * out), nz! - 0.3 * out]), i * 3);
		fields.lip[i] = Math.max(lip, 0.66 * out);
	}
}

export function hollow(s: Shape, skin: Skin, code: number, close: boolean): void {
	const inside = edges(skin, (i) => skin.fields.lip[i]! > 0.2);
	if (!inside.length) return;
	const mark = (code + FACE_MARK.inside) / MARKS;
	const put = (c: Put) => s.corners.push({ ...c, paint: PAINT.skin, hold: OWN, mark });
	const jaw = (i: number) => skin.fields.jaw[i]!;
	const rim = [...new Set(inside.flat())];
	const all = rim.map((i) => pointOf(skin, i));
	const mean = (k: number) => all.reduce((sum, p) => sum + p[k]!, 0) / all.length;
	const deep: Put = {
		p: [0, mean(1), mean(2) + 0.03],
		...{ n: [0, 0, -1], shade: 0, told: [0, 0.4 * JAW_SHARE] }
	};
	/** A lip is a finger thick: behind its edge it goes back up, or down, to the gums. */
	const back = (i: number): Put => {
		const [x, y, z] = pointOf(skin, i);
		const lower = jaw(i) > 0.45;
		const t = Math.max(1 - Math.abs(x) / 0.028, 0);
		// In the corners it is too narrow for the sun to get in.
		const away = Math.min(Math.max((Math.abs(x) - 0.014) / 0.005, 0), 1);
		return {
			p: [x * 0.92, y + (lower ? -0.004 : 0.004) * t, z + 0.008],
			n: unit([-x * 20, lower ? 0.6 : -0.6, -0.6 + 1.8 * away]),
			...{ shade: 0.45, told: [0, jaw(i) * JAW_SHARE] }
		};
	};
	const edge = (i: number): Put => ({ ...back(i), p: pointOf(skin, i), shade: 0.8 });
	for (const [i, j] of inside) {
		const four = [edge(j), edge(i), back(i), back(j)];
		for (const k of [0, 1, 2, 0, 2, 3]) put(four[k]!);
		for (const c of [back(j), back(i), deep]) put(c);
	}
	if (close) teeth(put, skin, rim);
}

/** One curved strip; the shader draws the gaps between the teeth. */
function teeth(put: (c: Put) => void, skin: Skin, rim: readonly number[]): void {
	const upper = rim.filter((i) => skin.fields.jaw[i]! < 0.3).map((i) => pointOf(skin, i));
	const line = curve(upper.map((p) => [p[0], p[1]]));
	const front = curve(upper.map((p) => [p[0], p[2]]));
	const at = (k: number, isTop: boolean): Put => {
		const x = TEETH.half * (k / 4);
		const [y, z] = [line(x * 0.4), front(0) + 0.0035 + x * x * 26];
		return {
			p: [x, y + (isTop ? TEETH.above : -TEETH.below + 0.0014 * (x / TEETH.half) ** 2), z],
			n: unit([x * 40, 0.05, -1]),
			...{ shade: (isTop ? 0.5 : 0.8) * (1 - 0.55 * (x / TEETH.half) ** 2), told: [1, 0] }
		};
	};
	for (let k = -4; k < 4; k++) {
		const four = [at(k, true), at(k, false), at(k + 1, false), at(k + 1, true)];
		for (const n of [0, 2, 1, 0, 3, 2]) put(four[n]!);
	}
}
