// Measured hands, bare arms and bare legs. An arm is one skin from the shoulder to the finger tips:
// whoever wears sleeves gets the part below the cuff of the very same net, so no seam can open.
import { HAND_UP } from '../models/border';
import type { Fine } from '../models/paint';
import type { Shape, V3 } from '../models/shape';
import { gradeOf, type Kind, type Shares } from './contract';
import { AXIS, type PeopleFile, skinOf } from './file';
import { put } from './skin';

export type Limb = { kind: Kind; shares?: Shares; right: boolean; fine: Fine };

/** Above the hem of a short sleeve the arm draws in a little, so that it never comes through. */
const under = (hem: number, [x, y, z]: V3): V3 => {
	const k = 1 - 0.16 * Math.min(Math.max((y - hem + 0.012) / 0.024, 0), 1);
	const [ax, az] = AXIS.arm(y);
	const side = Math.sign(x) || 1;
	return [side * ax + (x - side * ax) * k, y, az + (z - az) * k];
};

/** Skin of an arm from the finger tips up to a height, under cloth from its hem on. */
export function armInto(s: Shape, file: PeopleFile, who: Limb, to = HAND_UP, hem = 9): void {
	const skin = skinOf(file, 'arm', who.kind, who.shares ?? {}, gradeOf(who.fine));
	const from = s.corners.length;
	put(s, skin, {
		left: !who.right,
		// The nail and the creases of a finger are painted by where a point lies on it.
		told: (i) => [skin.fields.nail[i]!, skin.fields.tip[i]!],
		bent: (p) => under(hem, p),
		wanted: ([, y]) => to - y
	});
	// Only triangles that lie on the back of a finger as a whole have a part of its nail.
	for (let k = from; k < s.corners.length; k += 3) {
		const three = s.corners.slice(k, k + 3);
		if (three.some(({ told }) => !told?.[0]))
			for (const [n, corner] of three.entries())
				s.corners[k + n] = { ...corner, told: [0, corner.told?.[1] ?? 0] };
	}
}

/** Skin of a leg between two heights: from the shoe, or from the sole, up to under the hem. */
export function legInto(s: Shape, file: PeopleFile, who: Limb, from: number, to: number): void {
	const skin = skinOf(file, 'leg', who.kind, who.shares ?? {}, gradeOf(who.fine));
	put(s, skin, { left: !who.right, wanted: ([, y]) => Math.min(y - from, to - y) });
}
