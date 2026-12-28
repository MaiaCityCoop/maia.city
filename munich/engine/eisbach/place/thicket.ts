// What grows under the big trees: saplings that stretch after the light, thin poles between the old
// trunks, shrubs, the dark yew beside the bridge, and the wood's far side that closes the view. From
// the wave one sees hardly any crown, one sees this.
import { bridgeZ, eastAt, landAt, TREES, westAt } from '../plan';
import { bough, ELM, HORNBEAM, KINDS, known, type Leafy } from './boughs';
import type { HueName } from './leaves';
import { atWave } from '../seam';
import { add, Dice, mix, unit, type V3 } from './dice';
import { toWater, type Wood } from './trees';

/** A young tree in the shade: a thin stem that leans to the light, boughs in storeys. */
export function sapling(wood: Wood, x: number, z: number, tall: number, leafy: Leafy, dice: Dice) {
	const [far, side] = toWater(x, z);
	const lean = tall * (0.1 + 0.4 * Math.exp(-Math.max(far, 0) / 3.5)) * dice.next();
	const foot = landAt(x, z) - 0.05;
	const [ax, az] = [dice.swing() * 0.09 * tall, dice.swing() * 0.12 * tall];
	const bow = dice.next() * 6;
	const at: V3[] = Array.from({ length: 6 }, (_, i) => {
		const t = i / 5;
		return [
			x + (lean * side + ax) * t ** 1.4 + Math.sin(t * 5 + bow) * 0.05 * tall * t,
			foot + tall * t,
			z + az * t + Math.cos(t * 4 + bow) * 0.03 * tall * t
		];
	});
	const thick = 0.012 + tall * 0.0075;
	const radius = at.map((_, i) => thick * (1 - 0.19 * i));
	wood.tubes.put({ at, radius, sides: 4, bark: 'smooth', moss: 0.4, loose: 0.25 });
	const n = Math.round(4 + tall * 1.6);
	const turn = dice.next() * 6;
	for (let i = 0; i < n; i++) {
		const t = 0.2 + 0.8 * ((i + 0.5) / n);
		const k = Math.min(Math.floor(t * 5), 4);
		const from = add(at[k]!, add(at[k + 1]!, at[k]!, -1), t * 5 - k);
		const a = turn + i * 2.39996;
		const reach = tall * (0.34 - 0.2 * t) * (0.7 + 0.6 * dice.next()) + 0.25;
		const to: V3 = [
			from[0] + (Math.cos(a) + side * 0.35) * reach,
			from[1] + reach * (0.32 - 0.3 * dice.next()),
			from[2] + Math.sin(a) * reach
		];
		const arch = reach * 0.08;
		const bare = reach < 0.8 || far > 7;
		bough(wood, { from, to, arch, thick: 0.007 + reach * 0.006, leafy, dense: 7.5, bare }, dice);
	}
}

/** Many stems from one foot. */
function shrub(
	wood: Wood,
	x: number,
	z: number,
	tall: number,
	wide: number,
	leafy: Leafy,
	dice: Dice
) {
	const foot = landAt(x, z) - 0.05;
	const n = 7 + Math.round(wide * 2);
	for (let i = 0; i < n; i++) {
		const a = i * 2.39996 + dice.next();
		const out = (wide / 2) * (0.35 + 0.65 * dice.next());
		const up = tall * (1.05 - 0.5 * (out / wide) - 0.3 * dice.next());
		bough(
			wood,
			{
				from: [x + Math.cos(a) * 0.12, foot, z + Math.sin(a) * 0.12],
				to: [x + Math.cos(a) * out, foot + up, z + Math.sin(a) * out],
				...{ arch: 0.16 * tall, thick: 0.02, leafy, dense: 8 }
			},
			dice
		);
	}
}

/** The yew beside the bridge: dark all the year, a heap of hanging branches down to the ground. */
function yew(wood: Wood, x: number, z: number, tall: number, wide: number, dice: Dice): void {
	const foot = landAt(x, z) - 0.1;
	wood.tubes.put({
		at: [0, 0.3, 0.6, 0.95].map((t): V3 => [x + 0.15 * Math.sin(t * 5), foot + tall * t, z]),
		radius: [0.17, 0.13, 0.08, 0.02],
		...{ sides: 7, bark: 'furrowed', ribs: 0.3 }
	});
	const leafy: Leafy = { hue: 'yew', layers: ['yew'], card: 0.95 };
	for (let i = 0; i < 46; i++) {
		const t = i / 46;
		const a = i * 2.39996;
		const out = (wide / 2) * (1 - t ** 1.7) * (0.75 + 0.45 * dice.next()) + 0.3;
		const y = foot + 0.5 + tall * t * 0.92;
		const to: V3 = [x + Math.cos(a) * out, y + 0.2 - 0.14 * out, z + Math.sin(a) * out];
		if (to[2] > bridgeZ(to[0]) - 0.5) to[2] = bridgeZ(to[0]) - 0.5;
		bough(wood, { from: [x, y, z], to, arch: 0.3, thick: 0.03, leafy, dense: 4.4 }, dice);
	}
}

/** Saplings and shrubs behind the wire fence: a wall of leaves with black gaps. */
function understorey(wood: Wood, dice: Dice): void {
	for (let i = 0; i < 150; i++) {
		const z = mix(-679.5, -735, (i + dice.next()) / 150);
		const near = dice.next();
		const x = eastAt(z) + (z > -688 ? 3.4 : 2.6) + 11 * near ** 1.4;
		if (Math.abs(x - 924 - 0.02 * (z + 700)) < 0.7) continue;
		sapling(wood, x, z, 1.4 + 4.6 * dice.next() * (0.55 + 0.45 * near), dice.pick(KINDS), dice);
	}
	// In the west only a few: one looks through there.
	for (let i = 0; i < 17; i++) {
		const z = mix(-690, -734, (i + dice.next()) / 17);
		const x = westAt(z) - 1.6 - 9 * dice.next();
		sapling(wood, x, z, 1.5 + 2.6 * dice.next(), ELM, dice);
	}
	// Behind the yew, towards the street, it is thick again and still yellow in November.
	for (let i = 0; i < 44; i++) {
		const [x, z] = [mix(876, 898.5, dice.next()), mix(-667.5, -681, dice.next())];
		if (Math.abs(x - 888.6) < 2) continue;
		sapling(wood, x, z, 2.5 + 5.5 * dice.next(), dice.pick([ELM, ELM, HORNBEAM]), dice);
	}
	const rust: Leafy = { hue: 'beech', layers: ['thick', 'beech'], card: 0.7 };
	for (const [x, z, tall] of [
		[884, -693.5, 2.6],
		[882.5, -699, 2.2],
		[880.5, -707, 2.8],
		[884.5, -686, 2.1]
	] as const)
		shrub(wood, x, z, tall, 3.4, rust, dice);
	for (const [x, z, kind, tall, wide] of TREES) {
		if (kind === 'bush') shrub(wood, x, z, tall, wide, ELM, dice);
		if (kind === 'spruce') yew(wood, x, z, tall, wide, dice);
	}
}

/** Young trees that have grown up between the old ones, thin as an arm and pale, with leaves only
 * where they reach the light. */
function poles(wood: Wood, dice: Dice): void {
	for (let i = 0; i < 54; i++) {
		// The last fourteen stand in the west before the pale wall, bare up to the crown.
		const west = i >= 40;
		const z = west ? mix(-683, -716, (i - 40) / 14) : mix(-683, -728, (i + dice.next()) / 40);
		const x = west ? mix(876, 893, dice.next()) : eastAt(z) + 3 + 9 * dice.next();
		const tall = (west ? 6 : 7.5) + 5 * dice.next();
		const foot = landAt(x, z) - 0.05;
		const [lx, lz] = [-tall * (0.05 + 0.2 * dice.next()), tall * 0.16 * dice.swing()];
		const bow = dice.next() * 6;
		const at = Array.from({ length: 8 }, (_, k): V3 => {
			const t = k / 7;
			const curl = Math.sin(t * 4 + bow) * 0.025 * tall * t;
			return [x + lx * t ** 1.5 + curl, foot + tall * t, z + lz * t + curl];
		});
		const thick = 0.03 + 0.035 * dice.next();
		const radius = at.map((_, k) => thick * (1 - 0.1 * k));
		wood.tubes.put({ at, radius, sides: 5, bark: 'smooth', moss: 0.3, loose: 0.2 });
		const leafy = dice.pick(KINDS);
		for (let k = 0; k < 7; k++) {
			const from = at[3 + Math.floor(k * 0.7)]!;
			const a = k * 2.4 + bow;
			const reach = 1 + 1.3 * dice.next();
			const to: V3 = [
				from[0] + (Math.cos(a) - 0.3) * reach,
				from[1] + 0.5 * dice.next(),
				from[2] + Math.sin(a) * reach
			];
			bough(wood, { from, to, arch: 0.15, thick: 0.015, leafy, dense: 7, bare: k > 3 }, dice);
		}
	}
}

/** What closes the view: the wood's far side as large pictures of small leaves, darker the deeper
 * they stand. In the west only bushes at the foot of the pale wall. */
function backdrop(wood: Wood, alone: boolean, dice: Dice): void {
	const put = (x: number, y: number, z: number, size: number, hue: HueName, side: number) => {
		// In the city its own trees stand further out.
		if (!alone && !atWave(x, z)) return;
		const along = unit([dice.swing() * 0.4, 1, dice.swing() * 0.4]);
		const out: V3 = [side, 0.3 + 0.4 * dice.next(), dice.swing() * 0.7];
		const face = unit(
			add(out, along, -(out[0] * along[0] + out[1] * along[1] + out[2] * along[2]))
		);
		wood.cards.put({ at: [x, y, z], along, face, size, layer: 'thick', hue, loose: 0.3 }, dice);
		wood.canopy.add([x, y + size / 2, z], size * size * 0.3);
	};
	const hues = ['beech', 'hornbeam', 'maple', 'shrub'] as const;
	for (let i = 0; i < 520; i++) {
		const z = mix(-657, -777, (i + dice.next()) / 520);
		const x = (z > -676 ? 924 : 931) + 20 * dice.next();
		const y = landAt(x, z) - 0.6 + 12.5 * dice.next();
		put(x, y, z, 2.7 + 1.6 * dice.next(), dice.pick(hues), -1);
	}
	for (let i = 0; i < 180; i++) {
		const z = mix(-664, -752, (i + dice.next()) / 180);
		const x = 877 - 9 * dice.next() + 0.1 * (z + 700);
		put(x, landAt(x, z) - 0.5 + 2.6 * dice.next() ** 1.7, z, 1.2 + dice.next(), 'hedge', 1);
	}
}

export function thicket(wood: Wood, alone = true): void {
	known(wood, new Dice(301));
	understorey(wood, new Dice(302));
	poles(wood, new Dice(306));
	backdrop(wood, alone, new Dice(307));
}
