// Measured hands, bare arms and bare legs. An arm is one skin from the shoulder to the finger tips:
// whoever wears sleeves gets the part below the cuff of the very same net, so no seam can open.
import { HAND_UP } from '../models/border';
import { armHold, legHold } from '../models/grow/holds';
import type { Fine } from '../models/paint';
import type { Shape, V3 } from '../models/shape';
import { gradeOf, type Kind, type Shares } from './contract';
import { AXIS, type PeopleFile, skinOf } from './file';
import { heldBy, put } from './skin';

export type Limb = { kind: Kind; shares?: Shares; right: boolean; fine: Fine };

/** Above the hem of its cloth a limb draws in a little, so that it never comes through. */
const under = (limb: 'arm' | 'leg', hem: number, [x, y, z]: V3): V3 => {
	const k = 1 - 0.16 * Math.min(Math.max((y - hem + 0.012) / 0.024, 0), 1);
	const [ax, az] = AXIS[limb](y);
	const side = Math.sign(x) || 1;
	return [side * ax + (x - side * ax) * k, y, az + (z - az) * k];
};
/** How far the skin of a leg goes on under the hem of what is worn over it. */
const UNDER_HEM = 0.05;

/**
 * Where the skin is cut, under its cloth, it moves with the cloth, however long the triangles are;
 * and the longer they are, the further in it has to end.
 */
function tucked(s: Shape, from: number, to: number, limb: 'arm' | 'leg', fine: Fine): void {
	const k = fine === 'closest' ? 1 : fine ? 0.9 : limb === 'arm' ? 0.9 : 0.72;
	const [ax, az] = AXIS[limb](to);
	for (let i = from; i < s.corners.length; i++) {
		const corner = s.corners[i]!;
		const [x, y, z] = corner.p;
		if (y < to - 1e-4) continue;
		const side = Math.sign(x) || 1;
		const p: V3 = [side * ax + (x - side * ax) * k, y, az + (z - az) * k];
		s.corners[i] = { ...corner, p, hold: (limb === 'arm' ? armHold : legHold)(corner.p) };
	}
}

/** Skin of an arm from the finger tips up to a height, under cloth from its hem on. */
export function armInto(s: Shape, file: PeopleFile, who: Limb, to = HAND_UP, hem = 9): void {
	const skin = skinOf(file, 'arm', who.kind, who.shares ?? {}, gradeOf(who.fine));
	const from = s.corners.length;
	put(s, skin, {
		left: !who.right,
		// The nail and the creases of a finger are painted by where a point lies on it.
		told: (i) => [skin.fields.nail[i]!, skin.fields.tip[i]!],
		bent: (p) => under('arm', hem, p),
		wanted: ([, y]) => to - y
	});
	// Only triangles that lie on the back of a finger as a whole have a part of its nail.
	for (let k = from; k < s.corners.length; k += 3) {
		const three = s.corners.slice(k, k + 3);
		if (three.some(({ told }) => !told?.[0]))
			for (const [n, corner] of three.entries())
				s.corners[k + n] = { ...corner, told: [0, corner.told?.[1] ?? 0] };
	}
	tucked(s, from, to, 'arm', who.fine);
}

/** Skin of a leg between two heights: from the shoe, or from the sole, up to under the hem. */
export function legInto(s: Shape, file: PeopleFile, who: Limb, from: number, to: number): void {
	const skin = skinOf(file, 'leg', who.kind, who.shares ?? {}, gradeOf(who.fine));
	const clothed = to < 0.9;
	const start = s.corners.length;
	put(s, skin, {
		left: !who.right,
		// The knee bends as the cloth over it does.
		...(clothed && {
			bent: (p) => under('leg', to - UNDER_HEM, p),
			hold: (p, i) =>
				p[1] > 0.3 ? legHold(p) : heldBy(skin.holds.subarray(i * 3, i * 3 + 3), !who.right)
		}),
		wanted: ([, y]) => Math.min(y - from, to - y)
	});
	if (clothed) tucked(s, start, to, 'leg', who.fine);
}
