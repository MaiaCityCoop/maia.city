// What people wear on the trunk: shirts, jackets, coats, dresses, quilted jackets. A cut is a few
// numbers: where it ends, how loosely it lies, how straight it hangs, how it folds.
import { PAINT, type Fine } from './paint';
import { type Ring, Shape, type V3, type Hold } from './shape';
import { apart, armOf, legOf, type Sex, SKULL, trunkOf as body } from './grow/anatomy';
import { Field, soft } from './grow/field';
import { trunkHold } from './grow/holds';
import { between } from '../random';
import { heights, hem, noise, ridge, wrap } from './grow/wrap';

export type Cut = 'jacket' | 'shirt' | 'coat' | 'dress' | 'puffer';

type Spec = {
	hem: number;
	/** Height of the collar at the nape, and how much lower it lies at the throat. */
	neck: number;
	drop: number;
	ease: number;
	hang: number;
	/** How far folds stand out, in metres. */
	folds: number;
	/** A collar that stands and falls over, this high. */
	collar: number;
};
const SPECS: Record<Cut, Record<Sex, Spec>> = {
	shirt: {
		man: { hem: 0.86, neck: 1.518, drop: 0.05, ease: 0.008, hang: 0.07, folds: 0.013, collar: 0 },
		woman: { hem: 0.87, neck: 1.508, drop: 0.07, ease: 0.005, hang: 0.26, folds: 0.01, collar: 0 }
	},
	jacket: {
		man: {
			hem: 0.81,
			neck: 1.522,
			drop: 0.035,
			ease: 0.02,
			hang: 0.1,
			folds: 0.012,
			collar: 0.045
		},
		woman: {
			hem: 0.84,
			neck: 1.518,
			drop: 0.035,
			ease: 0.014,
			hang: 0.3,
			folds: 0.01,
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
			folds: 0.012,
			collar: 0.055
		},
		woman: {
			hem: 0.5,
			neck: 1.522,
			drop: 0.035,
			ease: 0.02,
			hang: 0.16,
			folds: 0.013,
			collar: 0.055
		}
	},
	dress: {
		man: { hem: 0.52, neck: 1.49, drop: 0.08, ease: 0.006, hang: 0.3, folds: 0.012, collar: 0 },
		woman: { hem: 0.52, neck: 1.485, drop: 0.085, ease: 0.005, hang: 0.55, folds: 0.013, collar: 0 }
	},
	puffer: {
		man: { hem: 0.84, neck: 1.53, drop: 0.02, ease: 0.036, hang: 0.12, folds: 0.006, collar: 0 },
		woman: { hem: 0.85, neck: 1.525, drop: 0.02, ease: 0.03, hang: 0.24, folds: 0.006, collar: 0 }
	}
};

/** Metres off the shoulders, where a sleeve has to meet it. */
const SHOULDER: Record<Cut, number> = {
	...{ shirt: 0.006, dress: 0.005, jacket: 0.012, coat: 0.013, puffer: 0.021 }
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
	...[0.54, 0.59, 0.64, 0.69, 0.74, 0.79, 0.83, 0.87, 0.905, 0.94, 0.975, 1.005, 1.035, 1.06],
	...[1.085, 1.115, 1.15, 1.19, 1.23, 1.265, 1.3, 1.335, 1.365, 1.39, 1.412, 1.432, 1.45, 1.466],
	...[1.478, 1.488, 1.497, 1.506, 1.515]
];
/** The rows a few steps away gets, and what a street's width leaves of them. */
const FEWER = [
	0.6, 0.72, 0.84, 0.92, 1.0, 1.06, 1.12, 1.2, 1.28, 1.35, 1.4, 1.435, 1.46, 1.485, 1.503
];
const FEWEST = [0.7, 0.9, 1.05, 1.2, 1.35, 1.435, 1.48];

/** Folds hang from the shoulders and the chest and gather at the waist. */
function foldOf(cut: Cut, { folds, hem: low }: Spec) {
	const quilted = cut === 'puffer';
	return (round: number, y: number): number => {
		const back = round < 0 ? 11.3 : 3.7;
		const lean = 0.7 * noise(round * 0.9 + 4, y * 6 + back);
		const hung = ridge(round * 1.55 + lean + back, y * 1.7) - 0.4;
		const across =
			ridge(round * 0.8 + 2.3 * noise(y * 5, round + back), y * 17 + round * 1.3) - 0.35;
		const waist = 1 - soft(0.02, 0.17, Math.abs(y - 1.07));
		const free = soft(1.33, low, y);
		if (quilted) return 0.011 * Math.abs(Math.sin(((y - low) * Math.PI) / 0.075)) ** 0.6 - 0.005;
		return (
			folds *
			soft(1.4, 1.3, y) *
			(hung * (0.2 + 0.9 * free) + across * 0.75 * waist * (cut === 'coat' ? 0.3 : 1))
		);
	};
}

/** A skirt swings out below the waist, more the lower it is. */
const flare = (cut: Cut, y: number) =>
	cut === 'dress'
		? 0.2 * Math.max(0.98 - y, 0) ** 1.15 + 0.012 * soft(1.0, 0.9, y)
		: (cut === 'coat' ? 0.06 * Math.max(0.95 - y, 0) : 0) + 0.023 * soft(1.12, 1.0, y);

/** The collar lies around the neck and falls over on itself, open at the throat. */
function collar(s: Shape, top: Ring, high: number, fine: Fine): void {
	const n = top.points.length;
	// From one side of the throat round the nape to the other.
	const gap = Math.max(Math.round(n * 0.06), 1);
	const pick = Array.from({ length: n + 1 - 2 * gap }, (_, i) => (i + Math.floor(n / 2) + gap) % n);
	const ring = (out: number, up: number, shade: number): Ring => ({
		points: pick.map((i, k): V3 => {
			const [x, y, z] = top.points[i]!;
			const far = Math.hypot(x, z - 0.012) || 1;
			// Pointed at its two ends.
			const end = 1 - Math.abs((k / (pick.length - 1)) * 2 - 1);
			const fall = up < 0 ? 1 + 0.55 * soft(0.25, 0, end) : 1;
			return [x * (1 + out / far), y + up * fall, 0.012 + (z - 0.012) * (1 + out / far)];
		}),
		holds: pick.map((i) => trunkHold([0, top.points[i]![1], 0]) as Hold),
		shades: pick.map(() => shade)
	});
	const rings = [
		ring(-0.006, -0.012, 0.5),
		ring(-0.015, high * 0.6, 0.85),
		ring(-0.01, high * 0.8, 1)
	];
	if (fine) rings.push(ring(0.001, high * 0.66, 1));
	rings.push(ring(0.022, -high * 0.3, 0.9));
	s.with(PAINT.top).loft(rings, false);
}

/** A neckline is round: how low it hangs by how far in front a point is, 0 to 1. */
function scoop(front: number): number {
	const ahead = front * 2 - 1;
	if (ahead < 0) return 0;
	return Math.sqrt(Math.max(1 - (1 - ahead * ahead) / 0.36, 0));
}

export function trunkOf(cut: Cut, fine: Fine, sex: Sex = 'man'): Shape {
	const spec = SPECS[cut][sex];
	const close = fine === 'closest';
	const open = cut === 'jacket' || cut === 'coat';
	const s = new Shape().with(open ? PAINT.open : PAINT.top);
	const tilt = (y: number, front: number) => -spec.drop * soft(1.36, spec.neck, y) * scoop(front);
	const sides = close ? 40 : fine ? 22 : 12;
	const rings = wrap({
		field: trunkField(sex),
		whole: wholeField(sex),
		rows: heights(close ? ROWS : fine ? FEWER : FEWEST, spec.hem, spec.neck),
		// Over the shoulders the rays start along the collar bones.
		broad: (y) => 0.155 * soft(1.3, 1.4, y) * soft(1.53, 1.47, y),
		sides,
		axis: (y) => [0, 0.004 + 0.012 * soft(1.4, 1.5, y)],
		tilt,
		ease: (y) =>
			between(spec.ease, SHOULDER[cut], soft(1.28, 1.39, y)) +
			flare(cut, y) +
			(fine ? 0 : 0.007 * soft(1.0, 0.9, y)),
		hang: (y) => (y > 1.36 ? 9 : cut === 'dress' && y < 1.02 ? 0.02 : spec.hang),
		...(fine && { fold: foldOf(cut, spec) }),
		most: (y) => (y > 1.36 ? 0.29 : 0.3),
		hold: trunkHold,
		skin: joined(sex),
		melts: 1.35
	});
	const [low, top] = [rings[0]!, rings[rings.length - 1]!];
	const under = hem(low, cut === 'puffer' ? 0.02 : 0.005, 0.05, true);
	const neck = hem(top, 0.004, 0.02, false);
	s.loft([under[1]!, under[0]!, ...rings, ...neck]);
	if (spec.collar) collar(s, top, spec.collar, fine);
	return s;
}
