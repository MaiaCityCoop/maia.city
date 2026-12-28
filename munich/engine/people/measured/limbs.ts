// Measured hands, bare arms and bare legs. An arm is one skin from the shoulder to the finger tips:
// whoever wears sleeves gets the part below the cuff of the very same net, so no seam can open.
import { HAND_UP } from '../models/border';
import { armHold, legHold } from '../models/grow/holds';
import { type Fine, PAINT } from '../models/paint';
import { type Hold, type Ring, Shape, type V3 } from '../models/shape';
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

/** Under a skirt a leg ends at half the thigh, a finger below the upper edge of its net. */
const ABOVE = 0.7;
/** Heights a leg needs a ring at: over the ankle, calf, below the knee, the knee; or up to a hem. */
const RINGS = { bare: [0.21, 0.32, 0.42, 0.51], hemmed: [0.23, 0.38], plain: [0.36] };
/** In the shoe it goes on as thin as here, for below it the net has heel and instep. */
const ANKLE = 0.13;

/** A round of points on a net at a height, its middle and its shade; `wider` as few corners need. */
function ringOn({ corners }: Shape, y: number, sides: number, wider: number): Ring {
	const cuts: [number, number][][] = [];
	let [shade, many] = [0, 0];
	for (let i = 0; i < corners.length; i += 3) {
		const own = [0, 1, 2].flatMap((k): [number, number][] => {
			const [a, b] = [corners[i + k]!, corners[i + ((k + 1) % 3)]!];
			if (a.p[1] > y === b.p[1] > y) return [];
			const t = (y - a.p[1]) / (b.p[1] - a.p[1]);
			shade += a.shade + (b.shade - a.shade) * t;
			many++;
			return [[a.p[0] + (b.p[0] - a.p[0]) * t, a.p[2] + (b.p[2] - a.p[2]) * t]];
		});
		if (own.length > 1) cuts.push(own);
	}
	const middle = ([0, 1] as const).map((k) => {
		const all = cuts.flatMap((cut) => cut.map((p) => p[k]));
		return (Math.min(...all) + Math.max(...all)) / 2;
	}) as [number, number];
	const points = Array.from({ length: sides }, (_, i): V3 => {
		// From the back over the inside to the front, as rounds() has it.
		const a = Math.PI + (i / sides) * Math.PI * 2;
		const [dx, dz] = [Math.sin(a), -Math.cos(a)];
		let far = 0;
		for (const cut of cuts) {
			const [[u, p], [v, q]] = cut.map(([x, z]) => {
				const [ox, oz] = [x - middle[0], z - middle[1]];
				return [oz * dx - ox * dz, ox * dx + oz * dz];
			}) as [[number, number], [number, number]];
			if (u * v <= 0 && u !== v) far = Math.max(far, p + (q - p) * (u / (u - v)));
		}
		return [middle[0] + dx * far * wider, y, middle[1] + dz * far * wider];
	});
	return { points, holds: points.map((p): Hold => legHold(p)), shade: shade / (many || 1) };
}

/** A leg a few steps off: rings round its net, which has twice the triangles between them. */
function plainLeg(s: Shape, file: PeopleFile, who: Limb, from: number, to: number): void {
	const clothed = to !== ABOVE;
	const net = put(new Shape(), skinOf(file, 'leg', who.kind, who.shares ?? {}, 'fine'), {
		left: !who.right
	});
	const hem = to - UNDER_HEM;
	const all = RINGS[who.fine ? (clothed ? 'hemmed' : 'bare') : 'plain'];
	const rows = all.filter((y) => y < (clothed ? hem : to) - 0.03);
	const [sides, wider] = who.fine ? [7, 1.04] : [5, 1.04];
	const last = clothed && who.fine && hem > from + 0.02 ? [hem, to] : [to];
	const rings = [from, ...rows, ...last].map((y): Ring => {
		const ring = ringOn(
			net,
			Math.min(Math.max(y, ANKLE), ABOVE),
			sides,
			clothed && y === to ? 0.78 : wider
		);
		return { ...ring, points: ring.points.map(([x, , z]): V3 => [x, y, z]) };
	});
	s.with(PAINT.skin).loft(rings);
}

/** Skin of a leg between two heights: from the shoe, or from the sole, up to under the hem. */
export function legInto(s: Shape, file: PeopleFile, who: Limb, from: number, to: number): void {
	const clothed = to < 0.9;
	if (who.fine !== 'closest') {
		plainLeg(s, file, who, from, clothed ? to : ABOVE);
		return;
	}
	// Of an ankle under a long hem a finger's breadth shows, and only in a step.
	const grade = gradeOf(to - from < 0.1 ? true : who.fine);
	const skin = skinOf(file, 'leg', who.kind, who.shares ?? {}, grade);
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
