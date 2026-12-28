// Thin hair, bald heads and shorn ones. Which it is stands with the person (thin in wardrobe.ts), and
// the skin of the head draws the line where hair begins anew (look/bald.glsl.ts); here grow the
// tufts, only where that same line leaves them.
import { type Fine, MARKS, PAINT } from '../models/paint';
import { type Hold, Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import { chance } from '../random';
import type { PeopleFile } from './file';
import type { Cut } from './hair-cuts';
import { gradeFor } from './hair-ground';
import { groundShare, IDS, mix, napeOf, path, soft, STRAND, strip } from './hair-grow';
import type { Lock } from './hair-locks';
import { BARE, type Thin } from './hair-more';
import { skullOf } from './hair-scalp';
import { under } from './hair-volume';

const HEAD: Hold = [B.head, 0, 0];
/** Metres from this head's own line where hair begins: above 0 it grows. The same as leftOf() in
 * look/bald.glsl.ts, where the skin asks. */
export function left(thin: Thin, field: number, [x, y, z]: V3): number {
	const inside = (field - 0.5) * BARE.field;
	const rim = BARE.rim - 0.012 * soft(0.03, 0.09, z) - 0.03 * soft(0.02, -0.04, z);
	// A wreath thins out towards its rim, which is no straight line.
	const uneven = 0.007 * Math.sin(x * 78 + 1) + 0.004 * Math.sin(x * 171 + z * 60);
	if (thin.front > 0.1) return Math.min(inside, (rim + uneven - y) * 0.75);
	const ahead = soft(0.03, -0.03, z);
	const temple = Math.exp(-(((Math.abs(x) - 0.05) / 0.02) ** 2)) * ahead * soft(1.665, 1.71, y);
	const line = inside - thin.front * ahead - thin.temples * temple;
	const [cx, cy, cz] = BARE.crown;
	const spot = Math.hypot(x - cx, (y - cy) * 0.7, z - cz) - thin.crown;
	return thin.crown ? Math.min(line, spot) : line;
}

export function thinHairOf(file: PeopleFile, thin: Thin, fine: Fine): Shape {
	const s = new Shape().with(PAINT.hair, HEAD);
	const skull = skullOf(file);
	// From far off the painted scalp is hair enough.
	if (!thin.tufts || !fine) return s;
	const cut: Cut = {
		...{ flow: 'back', top: thin.top, side: thin.side, nape: Math.min(thin.side, 0.012) },
		...{ high: 0.0095, beside: 0.006, rise: 0.25 },
		...{ wild: 0.2, tufts: thin.tufts, wide: 0.021, steps: 3 }
	};
	const grade = gradeFor(cut, fine);
	const near = fine === 'closest';
	under(s, cut, skull, near ? { ...grade, rows: 6 } : { ...grade, sides: 26, rows: 6 }, {
		inside: (way, on) => left(thin, skull.field(way), on),
		// All of it is counted from the bare spot, or its rim would be one long step in the net.
		crown: thin.front > 0.1 ? 0 : 0.48,
		// On top skin shows between the hairs.
		closed: ([, y]) => 1 - 0.4 * soft(1.72, 1.755, y)
	});
	// A few steps away the ground alone is hair; cards so short would be spots on it.
	if (!near) return s;
	const many = Math.round((thin.tufts * 1.35) / 0.43);
	for (let i = 0; i < many; i++) {
		// Evenly strewn, as in hair-roots.ts.
		const y = 1 - ((i + 0.5) / many) * 2;
		const flat = Math.sqrt(1 - y * y);
		const r = (salt: number) => chance(i + 3300, salt);
		const way = unit([
			Math.sin(i * 2.399963) * flat + (r(1) - 0.5) * 0.09,
			y + (r(2) - 0.5) * 0.09,
			Math.cos(i * 2.399963) * flat + (r(3) - 0.5) * 0.09
		]);
		const on = skull.over(way);
		const inside = left(thin, skull.field(way), on);
		// Round a bare crown the ground thins out by itself, and cards would begin there as blocks.
		const crown = on[1] > 1.71 && on[2] > 0;
		if (inside < (crown ? 0.013 : mix(0.004, 0.011, napeOf(on)))) continue;
		const depth = 0.45 + 0.4 * r(4);
		// Along every line where hair begins they are fine, or it would be a row of teeth.
		const wide = cut.wide * mix(0.36, 0.69, soft(0.008, 0.035, inside)) * (0.7 + 0.5 * r(5));
		const lock: Lock = i % 3 === 0 && inside > 0.02 ? 'shortC' : 'wisps';
		const root = { way, id: (i * 7) % IDS, depth, inside, wide, lock };
		const steps = path(cut, skull, root, cut.steps, groundShare(cut, 0));
		strip(s, steps, root, (r(7) - 0.5) * 0.5, () => mix(0.93, 1, depth));
	}
	return s;
}

/** Moves what hangs over the forehead clear of a child's, which is rounder than the common skull. */
export function clearOf(hair: Shape): Shape {
	for (const c of hair.corners) {
		const [x, y, z] = c.p;
		// The cards a little further than the ground, whose large faces would else come over them.
		const isGround = Math.floor(Math.round(c.mark! * MARKS) / STRAND.under) % 2 === 1;
		const far = isGround ? 0.0085 : 0.0115;
		const much =
			far * soft(-0.02, -0.07, z) * soft(1.775, 1.72, y) * soft(0.085, 0.05, Math.abs(x));
		if (much > 0) c.p = [x * (1 + much * 2), y, z - much];
	}
	return hair;
}
