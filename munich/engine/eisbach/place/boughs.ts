// Boughs: a bent limb, twigs to both sides in turn, flat sprays of leaves along them. And the ones
// people know here: before the concrete wall, down to the water where the bank bends, and out over
// the wave from the old trunks.
import { eastAt, ZERO } from '../plan';
import type { HueName } from './leaves';
import { add, cross, type Dice, unit, type V3 } from './dice';
import type { Layer } from './layers';
import { type Stem, toWater, type Wood } from './trees';
import type { Bark } from './tubes';

export type Leafy = { hue: HueName; layers: readonly Layer[]; card: number };
export const BEECH: Leafy = { hue: 'beech', layers: ['beech', 'hornbeam'], card: 0.5 };
export const HORNBEAM: Leafy = { hue: 'hornbeam', layers: ['hornbeam', 'beech'], card: 0.48 };
export const MAPLE: Leafy = { hue: 'maple', layers: ['maple'], card: 0.56 };
export const ELM: Leafy = { hue: 'shrub', layers: ['thick', 'mass'], card: 0.72 };
export const KINDS = [BEECH, HORNBEAM, ELM, BEECH, HORNBEAM, MAPLE, ELM] as const;

type Bough = {
	from: V3;
	/** Where its tip wants to go. */
	to: V3;
	/** Metres its middle rises over the straight line; it hangs when this is below 0. */
	arch: number;
	thick: number;
	leafy: Leafy;
	/** Sprays per metre. */
	dense: number;
	loose?: number;
	/** Far in the wood nobody sees the wood of a thin bough: leaves only. */
	bare?: boolean;
	/** The bark of the tree it belongs to. */
	bark?: Bark;
	dim?: number;
	/** How crooked it is; 1 is a young bough. */
	wavy?: number;
};

/** One bough: a bent limb, twigs to both sides in turn, and flat sprays of leaves along them. */
export function bough(wood: Wood, b: Bough, dice: Dice): void {
	const way = add(b.to, b.from, -1);
	const long = Math.hypot(...way);
	const steps = Math.max(Math.round(long / (b.thick > 0.03 ? 0.55 : 0.8)), 2);
	const at: V3[] = [];
	const [wx, wz] = [dice.next() * 6, dice.next() * 6];
	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		const p = add(b.from, way, t);
		const wild = 0.07 * long * t * (b.wavy ?? 1);
		at.push([
			p[0] + Math.sin(t * 5 + wx) * wild * 0.5,
			p[1] + b.arch * 4 * t * (1 - t) + Math.sin(t * 6 + wx * 2) * wild * 0.35,
			p[2] + Math.sin(t * 4 + wz) * wild * 0.5
		]);
	}
	const radius = at.map((_, i) => b.thick * (1 - 0.86 * (i / steps) ** 0.8));
	if (!b.bare)
		wood.tubes.put({
			at,
			radius,
			sides: b.thick > 0.05 ? 6 : b.thick > 0.03 ? 4 : 3,
			bark: b.bark ?? 'smooth',
			moss: 0.3,
			loose: 0.4
		});
	const n = Math.round(long * b.dense * 0.5);
	for (let i = 0; i < n; i++) {
		const t = 0.16 + 0.84 * ((i + dice.next() * 0.6) / n);
		const k = Math.min(Math.floor(t * steps), steps - 1);
		const p = add(at[k]!, add(at[k + 1]!, at[k]!, -1), t * steps - k);
		const dir = unit(add(at[k + 1]!, at[k]!, -1));
		const side = unit(cross(dir, [0, 1, 0]));
		const hand = i % 2 ? 1 : -1;
		const reach = (0.35 + 0.9 * dice.next()) * Math.min(1, 0.4 + long * 0.16) * (1.25 - t * 0.6);
		const out = unit(
			add(add(dir, side, hand * (0.9 + 0.5 * dice.next())), [0, 1, 0], -0.12 + 0.16 * dice.swing())
		);
		twig(wood, p, out, reach, b, dice);
	}
	leaf(wood, at.at(-1)!, unit(add(at.at(-1)!, at.at(-2)!, -1)), b, dice);
}

function twig(wood: Wood, p: V3, out: V3, reach: number, b: Bough, dice: Dice) {
	const end = add(p, out, reach);
	// Only on limbs one stands under; elsewhere the picture of the spray has twigs of its own.
	if (b.thick > 0.09)
		wood.tubes.put({
			at: [p, add(add(p, out, reach * 0.5), [0, 1, 0], 0.03), end],
			radius: [0.011, 0.008, 0.004],
			...{ sides: 3, bark: 'twig', loose: 0.7 }
		});
	const n = reach > 0.5 ? 2 : 1;
	for (let i = 0; i < n; i++) {
		const from = add(p, out, reach * (i / n) * 0.8);
		const turn = unit(add(out, cross(out, [0, 1, 0]), dice.swing() * 0.7));
		leaf(wood, from, turn, b, dice);
	}
}

/** A spray lies flat, its tip a little lower than its foot. */
function leaf(wood: Wood, at: V3, out: V3, b: Bough, dice: Dice): void {
	const { leafy, dim, loose = 1 } = b;
	const along = unit([out[0], out[1] * 0.6 - 0.16 - 0.5 * dice.next(), out[2]]);
	const tilt: V3 = [dice.swing() * 1.1, 1, dice.swing() * 1.1];
	const face = unit(
		add(tilt, along, -(tilt[0] * along[0] + tilt[1] * along[1] + tilt[2] * along[2]))
	);
	const size = leafy.card * (0.75 + 0.6 * dice.next());
	const layer = dice.pick(leafy.layers);
	wood.cards.put({ at, along, face, size, layer, hue: leafy.hue, loose, dim }, dice);
	wood.canopy.add(add(at, along, size / 2), size * size * 0.4);
}

/** The boughs people know: the one before the concrete wall, those that hang to the water where
 * the fence ends, and those that close the roof over the wave. */
export function known(wood: Wood, dice: Dice): void {
	const h = (y: number) => ZERO + y;
	const put = (from: V3, to: V3, arch: number, leafy: Leafy, dense = 5, thick = 0.035) =>
		bough(wood, { from, to, arch, thick, leafy, dense }, dice);
	// Before the wall (may14): a hornbeam's lowest bough, from behind the fence out to its end. The
	// bridge takes half its sky.
	const small: Leafy = { ...HORNBEAM, card: 0.36 };
	const low = { arch: 0.4, thick: 0.035, leafy: small, dense: 13, dim: 0.42 };
	for (const [from, to] of [
		[
			[920.6, h(5.2), -674.8],
			[917, h(2.5), -678.7]
		],
		[
			[920.2, h(4.4), -673.8],
			[916.9, h(2.75), -677]
		],
		[
			[920.8, h(4.4), -676.2],
			[917.4, h(2.9), -679.2]
		],
		[
			[920.4, h(4.9), -672.4],
			[916.6, h(3.1), -675.4]
		],
		[
			[920.4, h(5.4), -675.6],
			[917.3, h(3.6), -678],
			[
				[919.9, h(4.9), -676.8],
				[917.5, h(2.8), -680.2]
			],
			[
				[919.8, h(4.5), -677.6],
				[917.8, h(3.1), -680.9]
			],
			[
				[920.2, h(5), -676.4],
				[917, h(2.3), -679.6]
			]
		]
	] as [V3, V3][])
		bough(wood, { from, to, ...low }, dice);
	// Where the bank bends: down to the water, their tips in it.
	for (let i = 0; i < 24; i++) {
		const [a, b] = [dice.next(), dice.next()];
		const z = -695 - 11 * a;
		const x = eastAt(z) + 1.6 + b;
		put(
			[x, h(2 + 6.5 * b), z],
			[x - 3.2 - 3.4 * dice.next(), h(0.3 + 5.2 * b * b + 0.9 * a), z + 1.2 - 4 * dice.next()],
			...([0.5 + 0.5 * b, dice.pick([BEECH, HORNBEAM, ELM]), 6, 0.04] as const)
		);
	}
	for (const stem of wood.stems) limbs(wood, stem, dice);
	// The long crooked limb that crosses the picture from the first lime to the bridge (nov22).
	const lime = wood.stems.find((t) => t.x < 900 && t.z > -686);
	if (!lime) return;
	const limb = {
		arch: 0.9,
		thick: 0.12,
		leafy: BEECH,
		dense: 6,
		wavy: 3,
		bark: 'furrowed'
	} as const;
	for (const [y, to, thick] of [
		[8.1, [907.5, h(8.8), -675.2], 0.12],
		[7, [905.4, h(6.9), -689.5], 0.07],
		[8.8, [903.2, h(10.4), -674.5], 0.08],
		[9.4, [906.5, h(9.4), -681], 0.07]
	] as [number, V3, number][])
		bough(wood, { from: lime.at([0, y, 0]), to, ...limb, thick }, dice);
}

/** Low limbs of a tree at the edge, out over the stream and high enough to stand under. */
function limbs(wood: Wood, { x, z, tall, bole, bark, at }: Stem, dice: Dice): void {
	const [far, side] = toWater(x, z);
	if (far > 7 || tall < 10) return;
	const leafy = dice.pick(KINDS);
	const n = 3 + Math.round(bole * 5);
	for (let i = 0; i < n; i++) {
		const y = Math.min(5.2 + (4.6 * (i + dice.next())) / n, tall * 0.6);
		const from = at([0, y, 0]);
		const reach = (3.2 + 3.4 * dice.next()) * (0.6 + bole);
		const a = dice.swing() * 1.15;
		const to: V3 = [
			from[0] + Math.cos(a) * reach * side,
			from[1] + 0.8 - 1.7 * dice.next(),
			from[2] + Math.sin(a) * reach
		];
		const thick = 0.03 + bole * 0.11;
		bough(wood, { from, to, arch: 0.5, thick, leafy, dense: 5, wavy: 1.6, bark }, dice);
	}
}
