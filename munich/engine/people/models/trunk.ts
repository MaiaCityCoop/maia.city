// What people wear on the trunk: shirts, jackets, coats, dresses, quilted jackets. A cut is a few
// numbers: where it ends, how loosely it lies, how straight it hangs, how it folds.
import { type FoldName, heightAt } from '../look/folds';
import { MARKS, PAINT, TRUNK_MARK, type Fine } from './paint';
import { type Ring, Shape, type V3, type Hold } from './shape';
import { apart, armOf, legOf, type Sex, SKULL, trunkOf as body } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { skirtHold, trunkHold } from './grow/holds';
import { isMeasured } from '../measured';
import { measuredTrunk } from '../measured/cloth-trunk';
import { between } from '../random';
import { heights, hem, noise, type Wrap, wrap } from './grow/wrap';

export type Cut = 'jacket' | 'shirt' | 'coat' | 'dress' | 'midi' | 'puffer';
/** Hanging free below the waist, over both legs at once. */
export const SKIRTED = new Set<Cut>(['coat', 'dress', 'midi']);
/** Metres a skirt widens per metre it hangs. */
export const SWING: Partial<Record<Cut, number>> = { dress: -0.16, midi: -0.115, coat: -0.1 };
export const GOWNS = new Set<Cut>(['dress', 'midi']);

export type Spec = {
	hem: number;
	/** Height of the collar at the nape, and how much lower it lies at the throat. */
	neck: number;
	drop: number;
	ease: number;
	hang: number;
	/** A collar that stands and falls over, this high. */
	collar: number;
};
export const SPECS: Record<Cut, Record<Sex, Spec>> = {
	shirt: {
		man: { hem: 0.86, neck: 1.518, drop: 0.05, ease: 0.009, hang: 0.015, collar: 0 },
		woman: { hem: 0.87, neck: 1.508, drop: 0.07, ease: 0.006, hang: 0.05, collar: 0 }
	},
	jacket: {
		man: {
			hem: 0.81,
			neck: 1.522,
			drop: 0.035,
			ease: 0.018,
			hang: 0.02,
			collar: 0.045
		},
		woman: {
			hem: 0.84,
			neck: 1.518,
			drop: 0.035,
			ease: 0.014,
			hang: 0.04,
			collar: 0.04
		}
	},
	coat: {
		man: {
			hem: 0.54,
			neck: 1.526,
			drop: 0.03,
			ease: 0.026,
			hang: 0.03,
			collar: 0.055
		},
		woman: {
			hem: 0.5,
			neck: 1.522,
			drop: 0.035,
			ease: 0.02,
			hang: 0.08,
			collar: 0.055
		}
	},
	dress: {
		man: { hem: 0.52, neck: 1.49, drop: 0.08, ease: 0.006, hang: 0.3, collar: 0 },
		woman: { hem: 0.52, neck: 1.485, drop: 0.085, ease: 0.006, hang: 0.16, collar: 0 }
	},
	midi: {
		man: { hem: 0.3, neck: 1.49, drop: 0.08, ease: 0.006, hang: 0.3, collar: 0 },
		woman: { hem: 0.29, neck: 1.48, drop: 0.09, ease: 0.007, hang: 0.18, collar: 0 }
	},
	puffer: {
		man: { hem: 0.84, neck: 1.565, drop: 0.028, ease: 0.034, hang: 0.05, collar: 0 },
		woman: { hem: 0.85, neck: 1.555, drop: 0.028, ease: 0.028, hang: 0.12, collar: 0 }
	}
};

/** Metres off the shoulders, where a sleeve has to meet it. */
const SHOULDER: Record<Cut, number> = {
	...{ shirt: 0.006, dress: 0.005, midi: 0.005, jacket: 0.01, coat: 0.011, puffer: 0.018 }
};

const lifted = (sex: Sex) => armOf(sex).map((l) => ({ ...l, away: apart }));
/** The trunk with its shoulders. */
export const trunkField = (sex: Sex) => new Field([...body(sex), ...lifted(sex)]);
/** Trunk and arms without a cut between them, for normals no seam can be seen in. */
export const joined = (sex: Sex) => new Field([...body(sex), ...armOf(sex)]);
/** Everything that throws shade: arms, legs and head hang where they do when one stands. */
export const wholeField = (sex: Sex) =>
	new Field([...body(sex), ...armOf(sex), ...legOf(sex), SKULL]);

const ROWS = [
	...[0.35, 0.42, 0.51, 0.61, 0.71, 0.8, 0.855, 0.9, 0.95, 1.0, 1.09, 1.19],
	...[1.24, 1.285, 1.33, 1.37, 1.4, 1.425, 1.447, 1.467, 1.484, 1.498, 1.509]
];
/** The rows a few steps away gets, and what a street's width leaves of them. */
const FEWER = [0.42, 0.62, 0.8, 0.94, 1.08, 1.2, 1.31, 1.39, 1.438, 1.47, 1.497];
const FEWEST = [0.62, 0.92, 1.07, 1.3, 1.42, 1.48];

/** A shirt with a collar and buttons, or one that is worn in the trousers. */
export type Tucked = '' | 'collar' | 'tucked';
/** Only the measured body has these: a pullover, a hooded one, a jacket with lapels or a hood. */
export type Worn = Tucked | 'knit' | 'hood' | 'lapel';
const plainly = (worn: Worn): Tucked => (worn === 'collar' || worn === 'tucked' ? worn : '');
export const WORN: Record<Tucked, Record<Sex, Partial<Spec>>> = {
	'': { man: {}, woman: {} },
	collar: {
		man: { neck: 1.522, drop: 0.045, collar: 0.032, ease: 0.011, hem: 0.85 },
		woman: { neck: 1.514, drop: 0.055, collar: 0.028, ease: 0.008, hem: 0.86 }
	},
	tucked: {
		man: { neck: 1.522, drop: 0.045, collar: 0.032, ease: 0.012, hem: 0.985 },
		woman: { ease: 0.01, hem: 0.985 }
	}
};

/** What stands out of the smooth cut: seams of down, flutes of a skirt, and the fold maps. */
export function foldOf(cut: Cut, { hem: low }: Spec, close: boolean, sex: Sex) {
	const map: FoldName =
		cut === 'jacket' || cut === 'coat' ? 'jacketA' : sex === 'woman' ? 'shirtB' : 'shirtA';
	return (round: number, y: number): number => {
		if (cut === 'puffer')
			return close ? 0.011 * Math.abs(Math.sin(((y - low) * Math.PI) / 0.075)) ** 0.6 - 0.005 : 0;
		// Flutes of a skirt: seven or eight soft ones, each its own size, that open towards the hem;
		// their valleys are narrower than their backs.
		if (GOWNS.has(cut) && y < 0.95) {
			const at = Math.sin(
				round * 7 + 2.2 * noise(Math.sin(round) * 1.4 + 9, y * 1.5 + Math.cos(round))
			);
			const own = 0.6 + 0.8 * noise(Math.sin(round) * 2 + 3, Math.cos(round) * 2 + 5);
			return 0.03 * own * soft(0.96, low, y) * (1 - Math.abs(at) ** 1.4 * (at < 0 ? 1.7 : 0.5));
		}
		const lies = close ? 0.6 * heightAt(map, round, y) * soft(1.4, 1.32, y) : 0;
		// Over the hips a shirt has room, or the trousers show through it in a step.
		return (
			Math.max(lies, -0.003) +
			(SKIRTED.has(cut) ? 0 : 0.002 * soft(1.12, 0.9, y) * Math.sin(round) ** 2)
		);
	};
}

/** A skirt swings out below the waist, more the lower it is. */
const flare = (cut: Cut, y: number) =>
	GOWNS.has(cut)
		? 0.014 * soft(1.0, 0.9, y)
		: cut === 'coat'
			? 0.06 * Math.max(0.95 - y, 0) + 0.022 * soft(1.19, 0.97, y)
			: 0.004 * soft(1.2, 0.94, y);

/** The place this far down the cloth from its upper edge, and off it. */
function downFrom(rings: readonly Ring[], i: number, way: number, off: number): V3 {
	let left = way;
	for (let r = rings.length - 1; r > 0; r--) {
		const [a, b, n] = [rings[r]!.points[i]!, rings[r - 1]!.points[i]!, rings[r]!.normals![i]!];
		const long = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1e-6;
		if (left > long && r > 1) {
			left -= long;
			continue;
		}
		const t = left / long;
		return [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t + n[k]! * off) as unknown as V3;
	}
	return rings[0]!.points[i]!;
}
/** The collar lies around the neck and falls over on the very cloth below it, open at the throat. */
export function collar(
	s: Shape,
	rings: readonly Ring[],
	high: number,
	fine: Fine,
	open: number
): void {
	const top = rings[rings.length - 1]!;
	const n = top.points.length;
	// From one side of the throat round the nape to the other, so that what falls over faces out.
	const gap = Math.max(Math.round(n * open), 1);
	const pick = Array.from(
		{ length: n + 1 - 2 * gap },
		(_, i) => (i + Math.floor(n / 2) + gap) % n
	).reverse();
	const ring = (shade: number, at: (i: number, end: number) => V3): Ring => ({
		points: pick.map((i, k) => at(i, soft(0.25, 0, 1 - Math.abs((k / (pick.length - 1)) * 2 - 1)))),
		holds: pick.map((i) => trunkHold([0, top.points[i]![1], 0]) as Hold),
		shades: pick.map(() => shade)
	});
	const stand = (shade: number, out: number, up: number) =>
		ring(shade, (i, end) => {
			const [x, y, z] = top.points[i]!;
			const wide = 1 + out / (Math.hypot(x, z - 0.012) || 1);
			return [x * wide, y + up * (1 - 0.35 * end), 0.012 + (z - 0.012) * wide];
		});
	// Pointed at its two ends.
	const edge = (off: number, shade: number) =>
		ring(shade, (i, end) => downFrom(rings, i, high * (0.62 + 0.5 * end), off));
	const layers = fine ? [stand(0.5, -0.006, -0.012), stand(0.85, -0.011, high * 0.6)] : [];
	layers.push(stand(1, -0.006, high * 0.8));
	if (fine) layers.push(stand(1, 0.003, high * 0.62));
	layers.push(edge(0.007, 0.95));
	if (fine === 'closest') layers.push(edge(0.002, 0.4));
	s.with(PAINT.top).loft(layers, false);
}

/** A neckline is round: how low it hangs by how far in front a point is, 0 to 1. A deep one is
 * no wider for that, or the dress would slip off the shoulders. */
export function scoop(front: number, wide: number): number {
	const ahead = Math.max(front * 2 - 1, 0);
	return Math.max(1 - (1 - ahead * ahead) / wide, 0) ** 0.8;
}

const bump = (t: number) => Math.exp(-t * t);
/** Down is sewn in tubes, which need more rows than cloth that only hangs. */
const TUBES = Array.from({ length: 19 }, (_, i) => 0.84 + i * 0.0375).filter((y) => y < 1.4);
export const rowsOf = (cut: Cut, fine: Fine, spec: Spec) =>
	fine === 'closest'
		? heights(
				cut === 'puffer' ? [...TUBES, ...ROWS.filter((y) => y > 1.39)] : ROWS,
				spec.hem,
				spec.neck
			)
		: heights(fine ? FEWER : cut === 'shirt' ? FEWEST.slice(2) : FEWEST, spec.hem, spec.neck);

/** Between armpit and shoulder the trunk ends inside the sleeve, so that no ledge stands off it. */
const armhole = (y: number, fine: Fine) =>
	y < 1.355 || y > 1.445 || (fine !== true && y > 1.43)
		? 9
		: y > 1.43
			? 0.19
			: 0.16 + 0.054 * soft(1.38, 1.432, y) + (fine === 'closest' ? 0 : fine ? 0.004 : 0.02);
/** Half the width along the collar bones that rays start from. */
const bones = (y: number) => Math.min(0.155 * soft(1.3, 1.4, y), Math.max((1.543 - y) / 0.808, 0));

/** How a cut lies around the trunk. */
export function trunkWrap(cut: Cut, fine: Fine, sex: Sex, worn: Worn = ''): Wrap {
	const spec = { ...SPECS[cut][sex], ...WORN[plainly(worn)][sex] };
	const close = fine === 'closest';
	const tilt = (y: number, front: number) =>
		-spec.drop * soft(1.36, spec.neck, y) * scoop(front, GOWNS.has(cut) ? 0.45 : 0.8) -
		// The one ring a few steps away has there dips at the shoulder, into the sleeve.
		(fine === true
			? 0.013 * soft(0.75, 0.98, 4 * front * (1 - front)) * bump((y - 1.438) / 0.015)
			: 0);
	return {
		field: trunkField(sex),
		whole: wholeField(sex),
		rows: rowsOf(cut, fine, spec),
		// Over the shoulders the rays start along the collar bones.
		broad: bones,
		sides: close ? (GOWNS.has(cut) ? 38 : 32) : fine ? (GOWNS.has(cut) ? 20 : 16) : 9,
		axis: (y) => [0, 0.004 + 0.012 * soft(1.4, 1.5, y)],
		tilt,
		ease: (y, front) =>
			between(spec.ease, SHOULDER[cut], soft(1.28, 1.39, y)) -
			// Around the arm it goes under the sleeve.
			0.02 * soft(0.45, 0.8, 4 * front * (1 - front)) * soft(1.34, 1.37, y) * soft(1.43, 1.405, y) +
			flare(cut, y) +
			// The edge of a neck stands off the skin.
			(spec.collar ? 0 : 0.0055 * soft(spec.neck - 0.05, spec.neck - 0.01, y)) +
			// The fewer corners a model has, the more room its flat sides need over the hips.
			(close ? 0.002 : fine ? 0.01 : 0.029) * soft(1.02, 0.9, y) +
			// What is tucked in swells over the belt and lies flat under it.
			(worn === 'tucked' ? 0.014 * bump((y - 1.045) / 0.04) - 0.006 * soft(1.01, 0.99, y) : 0),
		taut: cut === 'puffer' ? 0 : 0.85,
		hang: (y) => (y > 1.36 ? 9 : y < 0.97 ? (SWING[cut] ?? spec.hang) : spec.hang),
		...(fine && {
			fold: foldOf(cut, spec, close, sex),
			mapped: !GOWNS.has(cut)
		}),
		...(!SKIRTED.has(cut) && { spans: sex === 'woman' ? 0.12 : 0.06 }),
		...(GOWNS.has(cut) && { spans: 0.32 }),
		most: (y, way) =>
			Math.min(
				y > 1.36 ? 0.29 : 0.33,
				armhole(y, fine) / Math.max(Math.abs(way[0]), 0.01) - bones(y)
			),
		hold: SKIRTED.has(cut) ? skirtHold : trunkHold,
		skin: joined(sex),
		melts: 1.35
	};
}

export function trunkOf(cut: Cut, fine: Fine, sex: Sex = 'man', worn: Worn = ''): Shape {
	if (isMeasured()) return measuredTrunk(sex, cut, fine, sex, worn);
	const spec = { ...SPECS[cut][sex], ...WORN[plainly(worn)][sex] };
	const open = cut === 'jacket' || cut === 'coat';
	const close = fine === 'closest';
	const code =
		TRUNK_MARK.trunk +
		(sex === 'woman' ? TRUNK_MARK.woman : 0) +
		(GOWNS.has(cut) ? TRUNK_MARK.gown : 0) +
		(worn && spec.collar ? TRUNK_MARK.collar : 0) +
		(worn === 'tucked' ? TRUNK_MARK.tucked : 0) +
		(cut === 'puffer' ? TRUNK_MARK.down : 0);
	const s = new Shape().with(open ? PAINT.open : PAINT.top).marked(code / MARKS);
	const rings = wrap(trunkWrap(cut, fine, sex, worn));
	const [low, top] = [rings[0]!, rings[rings.length - 1]!];
	const swing = -(SWING[cut] ?? 0);
	const under = hem(low, cut === 'puffer' ? 0.02 : 0.005, 0.05, true, swing);
	const neck = hem(top, 0.004, 0.02, false, spec.collar ? 0 : 0.35);
	// From across the street nobody looks up under a shirt, but under a coat one still sees its dark.
	const dark = SKIRTED.has(cut) ? [under[1]!] : [];
	// A few steps away one ring says enough about the thickness of a hem and of a neck.
	if (close) s.loft([under[1]!, under[0]!, ...rings, ...neck]);
	else s.loft(fine ? [under[1]!, ...rings, neck[1]!] : [...dark, ...rings]);
	// A shirt is closed but for its top button, a jacket stands open.
	if (spec.collar) collar(s, rings, spec.collar, fine, open ? 0.06 : 0.03);
	return s;
}
