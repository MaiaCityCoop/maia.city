// Tops of the measured crowd: shirts, jackets, coats, dresses and down, cut over the hull. They
// have the marks, hems and necklines of models/trunk.ts, because the shader paints by them.
import { type Fine, MARKS, PAINT, TRUNK_MARK } from '../models/paint';
import { type Hold, Shape, type V3 } from '../models/shape';
import type { Sex } from '../models/grow/anatomy';
import { soft } from '../models/grow/field';
import { seatHold, skirtHold, trunkHold } from '../models/grow/holds';
import { hem, type Wrap, wrap } from '../models/grow/wrap';
import { type Cut, foldOf, GOWNS, rowsOf, scoop, SKIRTED, type Spec } from '../models/trunk';
import { SPECS, SWING, WORN, type Worn } from '../models/trunk';
import type { Kind } from './contract';
import { body, gradeName, openArms, PIT_ROWS, wholeBody } from './cloth';
import { COAT, coatInto, coatPressed, coatRows } from './cloth-coat';
import { collarOn, hoodOn, type Neck, standOn } from './cloth-neck';

/**
 * Metres of air on the shoulder, at the chest and at the waist, and how much cloth may come in per
 * metre it hangs: next to nothing for what falls straight, more for what is cut to the waist.
 */
type Air = { top: number; chest: number; waist: number; hang: number };
const AIR: Record<Cut, Record<Sex, Air>> = {
	shirt: {
		man: { top: 0.003, chest: 0.007, waist: 0.01, hang: 0.05 },
		woman: { top: 0.002, chest: 0.003, waist: 0.007, hang: 0.16 }
	},
	jacket: {
		man: { top: 0.009, chest: 0.014, waist: 0.018, hang: 0.06 },
		woman: { top: 0.008, chest: 0.01, waist: 0.013, hang: 0.13 }
	},
	coat: {
		man: { top: 0.012, chest: 0.026, waist: 0.02, hang: COAT.man.hang },
		woman: { top: 0.011, chest: 0.015, waist: 0.014, hang: COAT.woman.hang }
	},
	dress: {
		man: { top: 0.002, chest: 0.003, waist: 0.006, hang: 0.3 },
		woman: { top: 0.002, chest: 0.003, waist: 0.006, hang: 0.3 }
	},
	midi: {
		man: { top: 0.002, chest: 0.003, waist: 0.007, hang: 0.3 },
		woman: { top: 0.002, chest: 0.003, waist: 0.008, hang: 0.26 }
	},
	puffer: {
		man: { top: 0.018, chest: 0.028, waist: 0.026, hang: 0.12 },
		woman: { top: 0.016, chest: 0.023, waist: 0.02, hang: 0.2 }
	}
};
const bump = (t: number) => Math.exp(-t * t);
/** What a pullover has more of than a shirt. */
const KNIT = { top: 0.004, chest: 0.006, waist: 0.007, hang: 0.03 } as const;

/** What is sewn to a thick sleeve has pads on its shoulders. */
const PADDED = new Set<Cut>(['jacket', 'coat', 'puffer']);
/** Metres a skirt comes in per metre it hangs: less than none. */
const swingOf = (cut: Cut, sex: Sex) => (cut === 'coat' ? COAT[sex].swing : SWING[cut]);

/** What lies around the neck, and how high it is. */
function neckOf(cut: Cut, worn: Worn, fine: Fine): readonly [Neck, number] | null {
	if (worn === 'hood') return ['hood', 0];
	// From 24 m on the collar of a shirt is less than two pixels high: its triangles go elsewhere.
	if (cut === 'shirt' && !fine) return null;
	if (cut === 'shirt') return worn === 'collar' || worn === 'tucked' ? ['collar', 0.036] : null;
	if (cut === 'jacket') return worn === 'lapel' ? ['collar', 0.042] : ['stand', 0.042];
	return cut === 'coat' ? ['collar', 0.052] : null;
}

/** The lines the shader paints by, but collars sit where a neck begins, not under the ears. */
function specOf(cut: Cut, sex: Sex, worn: Worn, fine: Fine): Spec {
	const more = worn === 'collar' || worn === 'tucked' ? WORN[worn][sex] : {};
	const spec = { ...SPECS[cut][sex], ...more };
	// Skin is kept down to the collarbones only, so no neckline of cloth is lower than those of shirts.
	if (GOWNS.has(cut)) Object.assign(spec, { neck: SPECS.shirt[sex].neck, drop: 0.052 });
	const neck = neckOf(cut, worn, fine);
	if (!neck) return spec;
	const [kind, high] = neck;
	const low = kind === 'stand' ? 0.012 : 0.02;
	return { ...spec, collar: high || 0.01, neck: spec.neck - low, drop: spec.drop + 0.008 };
}

function marksOf(cut: Cut, sex: Sex, worn: Worn): number {
	const open = cut === 'jacket' || cut === 'coat';
	const has = {
		trunk: true,
		woman: sex === 'woman',
		gown: GOWNS.has(cut),
		collar: cut === 'shirt' && (worn === 'collar' || worn === 'tucked'),
		tucked: worn === 'tucked',
		down: cut === 'puffer',
		lapel: open && (worn === 'lapel' || (cut === 'coat' && worn !== 'hood')),
		zip: open && worn !== 'lapel' && (cut === 'jacket' || worn === 'hood'),
		knit: cut === 'shirt' && (worn === 'knit' || worn === 'hood')
	};
	return Object.entries(has).reduce(
		(sum, [name, on]) => sum + (on ? TRUNK_MARK[name as keyof typeof TRUNK_MARK] : 0),
		0
	);
}

function layOf(kind: Kind, cut: Cut, fine: Fine, sex: Sex, worn: Worn, spec: Spec): Wrap {
	const own = AIR[cut][sex];
	const isKnit = cut === 'shirt' && (worn === 'knit' || worn === 'hood');
	const air = isKnit
		? { ...own, top: KNIT.top, chest: own.chest + KNIT.chest, waist: own.waist + KNIT.waist }
		: own;
	const close = fine === 'closest';
	const gown = GOWNS.has(cut);
	const skirted = SKIRTED.has(cut);
	const rows = rowsOf(cut, fine, spec);
	return {
		field: body(kind, { trunk: true, arms: true }, 'trunk', PADDED.has(cut)),
		whole: wholeBody(kind),
		rows: withPit(cut === 'coat' ? coatRows(rows, fine, sex) : rows, fine, cut === 'puffer'),
		broad: (y) => Math.min(0.13 * soft(1.3, 1.4, y), Math.max((1.56 - y) / 0.95, 0)),
		sides: close ? (gown ? 32 : 28) : fine ? (gown ? 16 : 14) : 8,
		axis: (y) => [0, 0.004 + 0.018 * soft(1.4, 1.5, y)],
		tilt: (y, front) => -spec.drop * soft(1.36, spec.neck, y) * scoop(front, gown ? 0.45 : 0.8),
		ease: (y) =>
			(y > 1.25
				? air.chest + (air.top - air.chest) * soft(1.3, 1.42, y)
				: air.waist + (air.chest - air.waist) * soft(1.02, 1.25, y)) +
			(spec.collar ? 0.003 : 0.0045) * soft(spec.neck - 0.05, spec.neck - 0.01, y) +
			(gown
				? 0.012 * soft(1.0, 0.9, y)
				: cut === 'coat'
					? 0.004 * soft(1.0, 0.9, y) + 0.05 * Math.max(0.95 - y, 0)
					: 0) +
			// Between few corners the blades and the skin of the nape would come through.
			(close ? 0 : (fine ? 0.002 : 0.009) * soft(1.25, 1.36, y) * soft(1.5, 1.46, y)) +
			// Over the hips it has room for what is worn under it.
			(skirted ? 0 : (cut === 'shirt' ? 0.005 : 0.013) * soft(1.02, 0.9, y)) +
			// Fewer rows run straight past the seat.
			(close
				? 0
				: cut === 'coat'
					? COAT[sex].air[fine ? 'fine' : 'plain'] * soft(1.05, 0.96, y)
					: fine
						? 0.007 * soft(1.02, 0.9, y)
						: 0.028 * soft(1.07, 0.96, y)) +
			(worn === 'tucked' ? 0.013 * bump((y - 1.045) / 0.04) - 0.006 * soft(1.01, 0.99, y) : 0),
		taut: cut === 'puffer' ? 0 : 0.9,
		hang: (y) => (y > 1.33 ? 9 : y < 0.97 ? (swingOf(cut, sex) ?? air.hang) : air.hang),
		...(fine && { fold: foldOf(cut, spec, close, sex), mapped: !gown }),
		...(!skirted && { spans: sex === 'woman' ? 0.14 : 0.1 }),
		...(gown && { spans: 0.32 }),
		// The arm presses on it from the side.
		most: (y, way) =>
			y > 1.33
				? 0.3
				: 0.172 + air.waist + 0.25 * Math.abs(way[2]) ** 3 + (skirted || y < 1 ? 0.2 : 0),
		hold: skirted ? skirtHold : hipHold(cut === 'shirt' ? 1 : 0.8),
		melts: 1.33
	};
}

/**
 * Over the hips a top goes along with the trousers under it, or they come through it in teeth; a
 * jacket has more room and is stiffer, so a step lifts its hem less.
 */
const hipHold =
	(much: number) =>
	(p: V3): Hold => {
		if (p[1] > 1.005) return trunkHold(p);
		const [hips, thigh, share] = seatHold(p);
		const front = p[2] < 0 ? much : (1 + much) / 2;
		// Before the belly the hem rises over a hand's breadth, or it has a point in the middle.
		const x = Math.abs(p[0]);
		const middle =
			1 + (soft(0, 0.105, x) / Math.max(soft(0, 0.055, x), 0.01) - 1) * soft(0, -0.05, p[2]);
		return [hips, thigh, share * soft(1.03, 0.98, p[1]) * front * middle];
	};

/** Rows further off do without: between them cloth runs straight anyway. */
const SPARED = { closest: [], fine: [0.62, 1.39, 1.497], plain: [0.62, 1.48] };
/** The high collar of a down jacket needs the row where it leaves the shoulder. */
const SPARED_DOWN = { closest: [], fine: [0.62, 1.39, 1.47], plain: [0.62, 0.92] };

/** Rows at the armpit in place of those next to them, so that the holes for the arms end sharp. */
function withPit(rows: readonly number[], fine: Fine, down: boolean): number[] {
	const [low, high] = PIT_ROWS;
	const free = fine ? 0.012 : 0.04;
	const spared: readonly number[] = (down ? SPARED_DOWN : SPARED)[gradeName(fine)];
	const others = rows.filter((y) => (y < low - free || y > high + free) && !spared.includes(y));
	return [...others, ...(fine ? [low, high] : [low])].sort((a, b) => a - b);
}

export function measuredTrunk(kind: Kind, cut: Cut, fine: Fine, sex: Sex, worn: Worn): Shape {
	const spec = specOf(cut, sex, worn, fine);
	const open = cut === 'jacket' || cut === 'coat';
	const close = fine === 'closest';
	const s = new Shape().with(open ? PAINT.open : PAINT.top);
	s.marked(marksOf(cut, sex, worn) / MARKS);
	const lay = layOf(kind, cut, fine, sex, worn, spec);
	const isCoat = cut === 'coat' && !!fine;
	const rings = isCoat ? coatPressed(wrap(lay), sex) : wrap(lay);
	const [low, top] = [rings[0]!, rings[rings.length - 1]!];
	// What is turned in moves as the cloth before it does, or it comes out in a step.
	const under = hem(
		low,
		cut === 'puffer' ? 0.02 : close ? 0.005 : 0.008,
		close ? 0.035 : 0.03,
		true,
		-(swingOf(cut, sex) ?? 0)
	).map((ring) => ({ ...ring, holds: ring.points.map((p) => lay.hold!(p)) }));
	const neck = hem(top, 0.004, 0.02, false, spec.collar ? 0 : 0.35);
	const [around, high] = neckOf(cut, worn, fine) ?? [null, 0];
	// Under a collar nobody sees how the neckline is turned in.
	const all = close
		? [under[1]!, under[0]!, ...rings, ...(around ? [neck[1]!] : neck)]
		: fine
			? [under[1]!, ...rings, ...(around ? [] : [neck[1]!])]
			: rings;
	if (isCoat) coatInto(s, all, spec.hem);
	else s.loft(all);
	// A collar shows every step of the shoulder beside it, a round neckline does not.
	const field = lay.field as ReturnType<typeof body>;
	openArms(s, sex, field, fine ? 0 : 0.015, around ? 0.015 : 0.04);
	const gap = open ? 0.07 : 0.035;
	if (around === 'collar') collarOn(s, rings, high, fine, gap);
	else if (around === 'stand') standOn(s, rings, high, fine, gap);
	else if (around === 'hood') hoodOn(s, rings, fine, 0.1);
	return s;
}
