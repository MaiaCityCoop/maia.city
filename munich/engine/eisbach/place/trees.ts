// The big trees over the stream. The city's plants grow the branches; here they get the shape of
// trees that stand close together: long bare trunks, crowns only at the top, everything leaning
// towards the one gap in the roof, which is the water.
import { grow, type Skeleton } from '../../plants/grow';
import { HABIT, type Habit, type Species } from '../../plants/species';
import { eastAt, type Kind, landAt, TREES, WAVE, westAt } from '../plan';
import type { Cards, HueName } from './leaves';
import type { Canopy } from './canopy';
import { add, Dice, mix, unit, type V3 } from './dice';
import type { Layer } from './layers';
import type { Bark, Tubes } from './tubes';

/** A trunk near the water, for boughs that are to grow out of it. */
export type Stem = { x: number; z: number; tall: number; bole: number; bark: Bark; at: Bend };
export type Wood = { tubes: Tubes; cards: Cards; canopy: Canopy; stems: Stem[] };

type Way = {
	species: Species;
	clear: number;
	leader: number;
	droop: number;
	hue: HueName;
	layers: readonly Layer[];
	bark: Bark;
	ribs: number;
	/** Degrees its limbs stand off the stem, below and at the top. */
	angle?: [number, number];
};
const WAYS: Record<Exclude<Kind, 'bush' | 'spruce'>, Way> = {
	lime: {
		...{ species: 'lime', clear: 0.36, leader: 0.62, droop: 0.35 },
		...{ hue: 'beech', layers: ['hornbeam', 'beech'], bark: 'furrowed', ribs: 0.3 }
	},
	maple: {
		...{ species: 'maple', clear: 0.38, leader: 0.6, droop: 0.15 },
		...{ hue: 'maple', layers: ['maple', 'beech'], bark: 'furrowed', ribs: 0.26 }
	},
	chestnut: {
		...{ species: 'chestnut', clear: 0.34, leader: 0.6, droop: 0.4 },
		...{ hue: 'chestnut', layers: ['ash', 'maple'], bark: 'furrowed', ribs: 0.3 }
	},
	robinia: {
		...{ species: 'robinia', clear: 0.42, leader: 0.55, droop: 0.2 },
		...{ hue: 'ash', layers: ['ash'], bark: 'furrowed', ribs: 0.2 }
	},
	hornbeam: {
		...{ species: 'hornbeam', clear: 0.26, leader: 0.7, droop: 0.15 },
		...{ hue: 'hornbeam', layers: ['hornbeam', 'beech'], bark: 'smooth', ribs: 0.34 }
	}
};

/** Metres from a place to the water's edge, and the side the water lies on: 1 east, -1 west. */
export function toWater(x: number, z: number): [far: number, side: 1 | -1] {
	return x < 911 ? [westAt(z) - x, 1] : [x - eastAt(z), -1];
}

type Bend = (p: V3) => V3;
/** Trees at the edge lean out over the water; the foot stays upright, the crown goes far. */
function leaning(x: number, z: number, tall: number, dice: Dice): Bend {
	const [far, side] = toWater(x, z);
	const pull = Math.exp(-Math.max(far, 0) / 6);
	const out = tall * (0.05 + 0.17 * pull) * (0.75 + 0.5 * dice.next()) * side;
	const along = tall * 0.06 * dice.swing();
	return ([px, py, pz]) => {
		const t = Math.max(py / tall, 0) ** 1.55;
		return [x + px + out * t, landAt(x, z) - 0.15 + py, z + pz + along * t];
	};
}

/** Pushed the same way as the points of the tree it belongs to. */
const turned = (bend: Bend, at: V3, way: V3): V3 => {
	const [a, b] = [bend(at), bend(add(at, way, 0.2))];
	return unit(add(b, a, -1));
};

type Grown = {
	x: number;
	z: number;
	tall: number;
	wide: number;
	bole: number;
	kind: Kind;
	moss?: number;
};
type Detail = { cards: number; card: number; limbs: number; fine: boolean };

function habitOf(way: Way, t: Grown, d: Detail): Habit {
	return {
		...HABIT[way.species],
		model: { tall: t.tall, wide: t.wide, trunk: t.bole },
		...{ clear: way.clear, leader: way.leader, droop: way.droop },
		outline: [0.5, 0.86, 1, 0.98, 0.84, 0.6, 0.22],
		...{ limbs: d.limbs, angle: way.angle ?? [66, 18], cards: d.cards, card: d.card }
	};
}

function woodOf(
	{ branches }: Skeleton,
	bend: Bend,
	way: Way,
	tubes: Tubes,
	d: Detail,
	seed: number,
	green: number
) {
	for (const b of branches) {
		// The thinnest are drawn as pictures; only what is thicker than a thumb is round.
		if (b.level === 2 && (!d.fine || b.radius[0]! < 0.036)) continue;
		const at = b.at.map(bend);
		// A limb begins inside the trunk, or one would see the hollow end of it.
		if (b.level === 1 && at.length > 1)
			at[0] = add(at[0]!, unit(add(at[0]!, at[1]!, -1)), 0.25 * branches[0]!.radius[0]!);
		const sides = b.level === 0 ? (d.fine ? 11 : 6) : b.level === 1 ? (d.fine ? 5 : 3) : 3;
		tubes.put({
			at,
			radius: b.level === 2 ? b.radius.map((r) => r * 0.8) : b.radius,
			...{ sides, seed, bark: b.level === 2 ? 'twig' : way.bark },
			...{ moss: (b.level === 0 ? 0.8 : 0.35) * green, loose: [0, 0.3, 0.7][b.level]! },
			ribs: b.level === 0 ? way.ribs : 0
		});
	}
}

/** The slim pale stems at the fence (may14): 12 cm thick there, measured against the distance, and
 * bare for as long as one can see them. */
const slim = (t: Grown): boolean => t.kind === 'hornbeam' && t.bole < 0.14;
const SLIM: Way = { ...WAYS.hornbeam, clear: 0.58, ribs: 0.12, angle: [36, 14] };

export function tree(wood: Wood, t: Grown, d: Detail, seed: number): void {
	if (t.kind === 'bush' || t.kind === 'spruce') return;
	const way = slim(t) ? SLIM : WAYS[t.kind];
	const dice = new Dice(seed);
	const skeleton = grow(habitOf(way, t, d), seed);
	const bend = leaning(t.x, t.z, t.tall, dice);
	woodOf(skeleton, bend, way, wood.tubes, d, seed, t.moss ?? 1);
	for (const s of skeleton.sprays) {
		const at = bend(s.at);
		const own = d.fine && s.size < 1.3 ? dice.pick(way.layers) : 'thick';
		const size = s.size * (own === 'thick' ? 1.35 : 1.05);
		const up: V3 = [0, 1, 0];
		// Leaves lie flat under a weak light, only the outermost stand as their branch does.
		const face = unit(add(s.face, up, 0.8));
		const along = turned(bend, s.at, s.along);
		wood.cards.put({ at, along, face, size, layer: own, hue: way.hue, loose: 0.8 }, dice);
		// Every second spray sits on a fan of bare twigs, which is all that winter leaves.
		if (dice.next() < 0.55) {
			const out = unit(add(add(s.along, s.open, 0.5), [0, 1, 0], 0.35));
			const lies = unit(
				add(s.face, out, -(s.face[0] * out[0] + s.face[1] * out[1] + s.face[2] * out[2]))
			);
			const wide = d.fine ? 1.9 + 0.9 * dice.next() : 2.8;
			wood.cards.put(
				{
					...{ at, along: turned(bend, s.at, out), face: lies, size: wide },
					layer: 'twigs',
					hue: 'twigs',
					loose: 0.7
				},
				dice
			);
		}
		wood.canopy.add(at, size * size * 0.42);
	}
	if (!d.fine) return;
	// The one behind the wall has its roots in there with it.
	if (t !== BESIDE) roots(wood.tubes, t, seed);
	wood.stems.push({ x: t.x, z: t.z, tall: t.tall, bole: t.bole, bark: way.bark, at: bend });
}

/** Roots that lie bare on the trodden slope, snake about and dive under. */
export function roots(tubes: Tubes, { x, z, bole }: Grown, seed: number): void {
	const dice = new Dice(seed + 400);
	const n = Math.round(5 + bole * 16);
	for (let i = 0; i < n; i++) {
		let turn = (i / n) * Math.PI * 2 + dice.swing() * 0.4;
		const long = (1.2 + dice.next() * 4.2) * (0.5 + bole * 1.6);
		// On the west slope a hundred years of feet have laid them bare.
		const thick = (0.018 + 0.04 * dice.next()) * (0.7 + bole) * (x < 911 ? 1.6 : 1);
		const steps = Math.max(Math.ceil(long / 0.55), 4);
		let [px, pz] = [x + Math.cos(turn) * bole * 0.9, z + Math.sin(turn) * bole * 0.9];
		const at: V3[] = [];
		const radius: number[] = [];
		for (let k = 0; k <= steps; k++) {
			const s = k / steps;
			const wave = Math.sin(k * 0.9 + i * 2.1) * 0.4;
			const [far] = toWater(px, pz);
			// Off a wall's edge no root goes.
			const drop = at.length ? at.at(-1)![1] - landAt(px, pz) : 0;
			if (far < 0.75 || drop > 0.45) break;
			const r = thick * (1 - 0.65 * s);
			const lift = 0.16 * bole * Math.exp(-k * 0.7) + r * (0.5 + 0.5 * wave) - 0.05 * s * s;
			at.push([px, landAt(px, pz) + lift, pz]);
			radius.push(r * (1 + 1.1 * Math.exp(-k * 0.8)));
			turn += dice.swing() * 0.5;
			px += Math.cos(turn) * (long / steps);
			pz += Math.sin(turn) * (long / steps);
		}
		if (at.length > 2) tubes.put({ at, radius, sides: 4, bark: 'root', moss: 0.25 });
	}
}

/** Where the wood goes on beyond the trees of the plan: thickly in the east, thinly in the west,
 * where one looks through it at the Haus der Kunst. */
function beyond(): Grown[] {
	const out: Grown[] = [];
	const dice = new Dice(77);
	const taken: [number, number][] = TREES.filter((t) => t[3] > 5).map(([x, z]) => [x, z]);
	const kinds = ['maple', 'lime', 'hornbeam', 'maple', 'robinia'] as const;
	for (let i = 0; i < 900 && out.length < 55; i++) {
		const [x, z] = [mix(879, 952, dice.next()), mix(-772, -668, dice.next())];
		const [far] = toWater(x, z);
		const east = x > 911;
		const path = east ? Math.abs(x - 924 - 0.02 * (z + 700)) < 1.2 : Math.abs(x - 889) < 2;
		const lawn = !east && z > -712 && x < 892;
		if (far < 1.6 || path || lawn || (z > -676 && x < 940)) continue;
		const room = east ? 4 : 6;
		if (taken.some(([a, b]) => Math.hypot(a - x, b - z) < room)) continue;
		taken.push([x, z]);
		const tall = 13 + 8 * dice.next();
		out.push({
			x,
			z,
			tall,
			wide: tall * 0.48,
			bole: 0.12 + 0.02 * tall * dice.next(),
			kind: dice.pick(kinds)
		});
	}
	return out;
}

/** The dark trunk one stands beside behind the wall's end (nov22, at the right edge). The plan does
 * not have it; its place is worked out from both photographs, to half a metre. */
const BESIDE: Grown = {
	x: 919.6,
	z: -680.45,
	tall: 21,
	wide: 10,
	bole: 0.4,
	kind: 'lime',
	moss: 0.2
};
/** The green behind the yew, towards the street, and what screens the pale wall in the west. */
const STREET: readonly Grown[] = [
	[889.5, -669.5, 13, 'maple'],
	[884, -674, 15, 'hornbeam'],
	[893, -672.5, 11, 'hornbeam'],
	[878.5, -668.5, 14, 'maple'],
	[881, -682, 12, 'maple'],
	[875, -676, 13, 'lime'],
	// Slim ones on the grass before the Haus der Kunst, which one sees only between them.
	[884, -690, 11, 'hornbeam'],
	[879, -696, 13, 'maple'],
	[873.5, -702, 12, 'maple'],
	[885, -704, 12, 'hornbeam'],
	[877, -710, 14, 'lime'],
	[871, -716, 12, 'maple'],
	[882.5, -717, 13, 'hornbeam'],
	[875, -725, 13, 'lime'],
	[884, -711, 9, 'maple'],
	// And in the corner between the wall, its fence and the street.
	[928.5, -672.5, 14, 'maple'],
	[934, -667.5, 15, 'lime'],
	[935.5, -676, 12, 'hornbeam']
].map(([x, z, tall, kind]) => {
	const high = tall as number;
	return { x, z, tall: high, wide: high * 0.5, bole: high * 0.011, kind } as Grown;
});

/** Across the street, where the city has trees of its own. */
const OPPOSITE = [
	[884, -646],
	[897, -642.5],
	[909, -639.5],
	[922, -636],
	[935, -632]
] as const;

/** The trees of the plan, the slim ones as thin as the photographs have them. */
const planned = (): Grown[] =>
	TREES.map(([x, z, kind, tall, wide, bole]) => {
		const t: Grown = { x, z, tall, wide, bole, kind };
		return slim(t) ? { ...t, bole: bole * 0.52, moss: 0.2 } : t;
	});

/** Every bole that is drawn, for whoever bumps into one. */
export const boles = (): Grown[] =>
	[BESIDE, ...STREET, ...planned(), ...beyond()].filter(
		({ kind }) => kind !== 'bush' && kind !== 'spruce'
	);

export function bigTrees(wood: Wood, alone: boolean): void {
	if (alone)
		OPPOSITE.forEach(([x, z], i) => {
			const t: Grown = { x, z, tall: 13.5 + (i % 3), wide: 7.5, bole: 0.17, kind: 'lime' };
			tree(wood, t, { cards: 130, card: 1.6, limbs: 7, fine: false }, i + 411);
		});
	tree(wood, BESIDE, { cards: 420, card: 0.92, limbs: 12, fine: true }, 9);
	STREET.forEach((t, i) => {
		tree(wood, t, { cards: i < 6 ? 170 : 110, card: 1.6, limbs: 7, fine: false }, i + 311);
	});
	planned().forEach((t, i) => {
		const { x, z, tall, wide } = t;
		const near = Math.hypot(x - WAVE.at[0], z - WAVE.at[1]);
		const fine = near < 24;
		const cards = fine ? Math.round(52 * wide * (tall / 18)) : Math.round(17 * wide);
		const limbs = fine ? (slim(t) ? 7 : 12) : 8;
		tree(wood, t, { cards, card: fine ? 0.92 : 1.6, limbs, fine }, i + 11);
	});
	beyond().forEach((t, i) => {
		tree(wood, t, { cards: 85, card: 2.1, limbs: 5, fine: false }, i + 211);
	});
}
