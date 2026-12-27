// Thin hair, bald heads and shorn ones. Which it is stands with the person (thin in wardrobe.ts), and
// the skin of the head draws the line where hair begins anew (look/bald.glsl.ts); here grow the
// tufts, only where that same line leaves them.
import { type Fine, PAINT } from '../models/paint';
import { type Hold, Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import { chance } from '../random';
import type { PeopleFile } from './file';
import type { Cut } from './hair-cuts';
import { IDS, mix, path, soft, strip } from './hair-grow';
import { BARE, type Thin } from './hair-more';
import { skullOf } from './hair-scalp';

const HEAD: Hold = [B.head, 0, 0];
/** Metres from this head's own line where hair begins: above 0 it grows. The same as leftOf() in
 * look/bald.glsl.ts, where the skin asks. */
export function left(thin: Thin, field: number, [x, y, z]: V3): number {
	const inside = (field - 0.5) * BARE.field;
	const rim = BARE.rim - 0.012 * soft(0.03, 0.09, z) - 0.006 * soft(0, -0.05, z);
	if (thin.front > 0.1) return Math.min(inside, (rim - y) * 1.1);
	const ahead = soft(0.03, -0.03, z);
	const temple = Math.exp(-(((Math.abs(x) - 0.05) / 0.02) ** 2)) * ahead * soft(1.69, 1.715, y);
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
		...{ wild: 0.35, tufts: thin.tufts, wide: 0.0085, steps: 4 }
	};
	const [share, steps] = fine === 'closest' ? [1, cut.steps] : [0.42, 2];
	const many = Math.round((thin.tufts * share) / 0.43);
	for (let i = 0; i < many; i++) {
		// Evenly strewn, as in hair.ts.
		const y = 1 - ((i + 0.5) / many) * 2;
		const flat = Math.sqrt(1 - y * y);
		const r = (salt: number) => chance(i + 3300, salt) - 0.5;
		const way = unit([
			Math.sin(i * 2.399963) * flat + r(1) * 0.09,
			y + r(2) * 0.09,
			Math.cos(i * 2.399963) * flat + r(3) * 0.09
		]);
		const inside = left(thin, skull.field(way), skull.over(way));
		if (inside < 0.002) continue;
		const top = soft(1.7, 1.74, skull.over(way)[1]);
		// On top fewer tufts are left, and finer ones.
		if (top > 0.5 && chance(i + 3300, 6) < 0.3) continue;
		const depth = 0.55 + 0.45 * chance(i + 3300, 4);
		const wide =
			(cut.wide / Math.sqrt(share)) *
			(0.7 + 0.5 * chance(i + 3300, 5)) *
			mix(0.6, 1, soft(0, 0.02, inside));
		const root = { way, id: (i * 7) % IDS, depth, inside, wide };
		const light = soft(0.1, 1, depth);
		strip(
			s,
			path(cut, skull, root, steps),
			root,
			r(7) * 0.6,
			(v) => light * (0.7 + 0.3 * soft(0, 0.3, v))
		);
	}
	return s;
}

/** Moves what hangs over the forehead clear of a child's, which is rounder than the common skull. */
export function clearOf(hair: Shape): Shape {
	for (const c of hair.corners) {
		const [x, y, z] = c.p;
		const much =
			0.0095 * soft(-0.035, -0.065, z) * soft(1.752, 1.725, y) * soft(0.085, 0.05, Math.abs(x));
		if (much > 0) c.p = [x * (1 + much * 2), y, z - much];
	}
	return hair;
}
