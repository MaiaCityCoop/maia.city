// Tops of the measured crowd: shirts, jackets, coats, dresses and down, cut over the hull. They
// have the marks, hems and necklines of models/trunk.ts, because the shader paints by them.
import { type Fine, MARKS, PAINT, TRUNK_MARK } from '../models/paint';
import { Shape } from '../models/shape';
import type { Sex } from '../models/grow/anatomy';
import { soft } from '../models/grow/field';
import { skirtHold, trunkHold } from '../models/grow/holds';
import { hem, type Wrap, wrap } from '../models/grow/wrap';
import { collar, type Cut, foldOf, GOWNS, rowsOf, scoop, SKIRTED } from '../models/trunk';
import { type Spec, SPECS, SWING, WORN, type Worn } from '../models/trunk';
import type { Kind } from './contract';
import { body, openArms, wholeBody } from './cloth';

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
		man: { top: 0.012, chest: 0.02, waist: 0.026, hang: 0.03 },
		woman: { top: 0.011, chest: 0.015, waist: 0.02, hang: 0.1 }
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
/** More rows over the shoulders, where a top lies on the body and is seen most. */
const bump = (t: number) => Math.exp(-t * t);

function layOf(kind: Kind, cut: Cut, fine: Fine, sex: Sex, worn: Worn, spec: Spec): Wrap {
	const air = AIR[cut][sex];
	const close = fine === 'closest';
	const gown = GOWNS.has(cut);
	const skirted = SKIRTED.has(cut);
	return {
		field: body(kind, { trunk: true, arms: true }, 'trunk'),
		whole: wholeBody(kind),
		rows: rowsOf(cut, fine, spec),
		broad: (y) => Math.min(0.13 * soft(1.3, 1.4, y), Math.max((1.56 - y) / 0.95, 0)),
		sides: close ? (gown ? 38 : 34) : fine ? (gown ? 20 : 16) : 9,
		axis: (y) => [0, 0.004 + 0.018 * soft(1.4, 1.5, y)],
		tilt: (y, front) => -spec.drop * soft(1.36, spec.neck, y) * scoop(front, gown ? 0.45 : 0.8),
		ease: (y) =>
			(y > 1.25
				? air.chest + (air.top - air.chest) * soft(1.3, 1.42, y)
				: air.waist + (air.chest - air.waist) * soft(1.02, 1.25, y)) +
			(spec.collar ? 0.003 : 0.0045) * soft(spec.neck - 0.05, spec.neck - 0.01, y) +
			(gown ? 0.012 * soft(1.0, 0.9, y) : cut === 'coat' ? 0.05 * Math.max(0.95 - y, 0) : 0) +
			// Over the hips it has room for what is worn under it.
			(skirted ? 0 : 0.005 * soft(1.02, 0.9, y)) +
			(close ? 0 : fine ? 0.006 : 0.018) * soft(1.02, 0.9, y) +
			(worn === 'tucked' ? 0.013 * bump((y - 1.045) / 0.04) - 0.006 * soft(1.01, 0.99, y) : 0),
		taut: cut === 'puffer' ? 0 : 0.9,
		hang: (y) => (y > 1.33 ? 9 : y < 0.97 ? (SWING[cut] ?? air.hang) : air.hang),
		...(fine && { fold: foldOf(cut, spec, close, sex), mapped: !gown }),
		...(!skirted && { spans: sex === 'woman' ? 0.14 : 0.1 }),
		...(gown && { spans: 0.32 }),
		// The arm presses on it from the side.
		most: (y, way) =>
			y > 1.33
				? 0.3
				: 0.172 + air.waist + 0.25 * Math.abs(way[2]) ** 3 + (skirted || y < 1 ? 0.2 : 0),
		hold: skirted ? skirtHold : trunkHold,
		melts: 1.33
	};
}

export function measuredTrunk(kind: Kind, cut: Cut, fine: Fine, sex: Sex, worn: Worn): Shape {
	const spec = { ...SPECS[cut][sex], ...WORN[worn][sex] };
	const open = cut === 'jacket' || cut === 'coat';
	const close = fine === 'closest';
	const skirted = SKIRTED.has(cut);
	const code =
		TRUNK_MARK.trunk +
		(sex === 'woman' ? TRUNK_MARK.woman : 0) +
		(GOWNS.has(cut) ? TRUNK_MARK.gown : 0) +
		(worn && spec.collar ? TRUNK_MARK.collar : 0) +
		(worn === 'tucked' ? TRUNK_MARK.tucked : 0) +
		(cut === 'puffer' ? TRUNK_MARK.down : 0);
	const s = new Shape().with(open ? PAINT.open : PAINT.top).marked(code / MARKS);
	const lay = layOf(kind, cut, fine, sex, worn, spec);
	const rings = wrap(lay);
	const [low, top] = [rings[0]!, rings[rings.length - 1]!];
	const under = hem(low, cut === 'puffer' ? 0.02 : 0.005, 0.05, true, -(SWING[cut] ?? 0));
	const neck = hem(top, 0.004, 0.02, false, spec.collar ? 0 : 0.35);
	if (close) s.loft([under[1]!, under[0]!, ...rings, ...neck]);
	else s.loft(fine ? [under[1]!, ...rings, neck[1]!] : [...(skirted ? [under[1]!] : []), ...rings]);
	openArms(s, 0, sex, lay.field as ReturnType<typeof body>, skirted);
	if (spec.collar) collar(s, rings, spec.collar, fine, open ? 0.06 : 0.03);
	return s;
}
