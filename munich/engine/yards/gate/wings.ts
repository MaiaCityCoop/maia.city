// The two wings of a gate, on hinges behind the frame: folded back against the walls by day, shut
// at night. Oak with panels and long iron straps, painted steel, or bars one sees through.
import type { Soup } from '../../facades/soup';
import { chance, SPRING, type WayIn } from '../plan';
import { Axes, block, type Range, type Rgb, skin } from './frame';
import { rod } from './rods';

/** Metres in from the wall's face where the gate hangs. */
export const HINGE = 0.5;
/** No wing is higher; what is left over it is a fanlight. */
const TALL = 2.75;

const OAK: Rgb[] = [
	[96, 66, 42],
	[74, 50, 34],
	[112, 82, 54],
	[56, 66, 52],
	[86, 40, 30]
];
const PAINT: Rgb[] = [
	[92, 98, 98],
	[62, 78, 68],
	[108, 100, 86],
	[70, 80, 96],
	[122, 120, 114],
	[88, 48, 40]
];
const IRON: Rgb = [40, 41, 43];

/** How high the wings are: up to where the vault springs, or to the ceiling. */
export function wingHigh(way: WayIn): number {
	const room = way.kind === 'vault' ? way.high - way.wide * SPRING : way.high - 0.12;
	return Math.min(room, TALL);
}

/** The axes of one wing: metres from its hinge, metres off its face, metres up. */
class Leaf extends Axes {
	constructor(
		way: WayIn,
		private side: number,
		private open: number
	) {
		super(way);
	}
	private turn(x: number, z: number): [number, number] {
		const a = (this.open * Math.PI) / 2;
		const [c, s] = [Math.cos(a), Math.sin(a)];
		// Shut it reaches to the middle; open it lies along the wall, its street side towards us.
		return [x * s - z * c, -this.side * (x * c + z * s)];
	}
	override at(x: number, z: number, y: number) {
		const [t, s] = this.turn(x, z);
		return super.at(HINGE + t, this.side * (this.way.wide / 2 - 0.045) + s, y);
	}
	override to(x: number, z: number, y: number) {
		const [t, s] = this.turn(x, z);
		return super.to(t, s, y);
	}
}

/** Both wings of a way, standing open by `open`, 0 to 1. */
export function wings(soup: Soup, way: WayIn, open: number): void {
	const wide = way.wide / 2 - 0.06;
	const high = wingHigh(way) - 0.02;
	const at = [HINGE + wide * 0.5 * open, 0, 1.4] as const;
	const oak = skin(way, 'passWood', OAK[Math.floor(chance(way, 21) * OAK.length)]!, {
		at,
		first: 1
	});
	const paint = skin(way, 'passIron', PAINT[Math.floor(chance(way, 22) * PAINT.length)]!, { at });
	const iron = skin(way, 'passIron', IRON, { at });
	const wooden = way.kind === 'vault' || way.kind === 'flat';
	for (const side of [-1, 1]) {
		const leaf = new Leaf(way, side, open);
		const box = (x: Range, z: Range, y: Range, made = oak) => block(soup, leaf, x, z, y, made);
		if (way.kind === 'grille') {
			for (const x of [0, wide - 0.05]) box([x, x + 0.05], [0, 0.05], [0.06, high], iron);
			for (const y of [0.06, 1.05, high - 0.05])
				box([0, wide], [0.005, 0.045], [y, y + 0.045], iron);
			const n = Math.round(wide / 0.115);
			for (let i = 1; i < n; i++) {
				const x = (wide * i) / n;
				rod(soup, leaf, [x, 0.025, 0.08], [x, 0.025, high - 0.02], 0.0105, iron);
			}
			box([0.02, wide - 0.02], [0.018, 0.03], [0.08, 0.42], iron);
		} else if (wooden) {
			box([0, wide], [0.012, 0.055], [0.05, high]);
			const thin = { ...oak, first: 0 };
			const mid = high * 0.42;
			// Stiles and rails stand proud of the boards on both faces.
			for (const x of [0, wide - 0.12]) box([x, x + 0.12], [-0.008, 0.075], [0.05, high], thin);
			for (const [y, tall] of [
				[0.05, 0.24],
				[mid, 0.14],
				[high - 0.13, 0.13]
			] as const)
				box([0.12, wide - 0.12], [-0.008, 0.075], [y, y + tall], thin);
			for (const y of [0.36, high - 0.3])
				box([0, wide * 0.72], [0.075, 0.083], [y, y + 0.055], iron);
			box([wide - 0.1, wide - 0.05], [0.075, 0.09], [0.98, 1.2], iron);
			rod(soup, leaf, [wide - 0.075, 0.12, 1.1], [wide - 0.2, 0.12, 1.1], 0.01, iron);
			box([0.12, wide - 0.12], [0.075, 0.08], [0.07, 0.27], iron);
		} else {
			box([0, wide], [0.015, 0.04], [0.05, high], paint);
			for (const x of [0, wide / 2 - 0.02, wide - 0.05])
				box([x, x + 0.05], [0, 0.055], [0.05, high], paint);
			for (const y of [0.05, 0.95, high - 0.05]) box([0, wide], [0, 0.055], [y, y + 0.05], paint);
			box([wide - 0.1, wide - 0.05], [0.055, 0.075], [1, 1.16], iron);
			rod(soup, leaf, [wide - 0.075, 0.1, 1.08], [wide - 0.2, 0.1, 1.08], 0.01, iron);
		}
	}
}
