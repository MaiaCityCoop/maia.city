// What hangs, leans and stands in a gateway and beside it: number, lamp and the signs of the trades
// in the yard, letter boxes, a board with notices, bells, the meter, the door to the stairs, pipes,
// beams, bicycles, and the stones that kept the cart wheels off the corners.
import type { House } from '../../facades/houses';
import { NAMES, YARDS } from '../../facades/goods/names';
import type { Soup } from '../../facades/soup';
import { chance, type WayIn } from '../plan';
import { Axes, block, type Range, type Rgb, skin } from './frame';
import { IRON, overhead, ribsOf, type Spot } from './overhead';
import { type Bike, bicycle, rod, type V3 } from './rods';
import { floorOf, washOf } from './shell';
import { HINGE, wingHigh } from './wings';

type Find = (i: number) => House | undefined;
const pickOf = <T>(way: WayIn, n: number, list: readonly T[]): T =>
	list[Math.floor(chance(way, n) * list.length)]!;

/** A box on one of the two walls (side -1 left, 1 right) that stands out by `out`. */
function hung(
	{ soup, axes, way, half }: Spot,
	side: number,
	t: Range,
	y: Range,
	out: number,
	o: { stuff: Parameters<typeof skin>[1]; rgb: Rgb; first?: number; size?: number }
): void {
	const at = [(t[0] + t[1]) / 2, side * (half - out), (y[0] + y[1]) / 2] as const;
	const size = [t[1] - t[0], y[1] - y[0], o.size ?? 0, 0] as const;
	const made = skin(way, o.stuff, o.rgb, { at, first: o.first, size });
	const s: Range = side > 0 ? [half - out, half] : [-half, -half + out];
	const plain = o.stuff === 'passPlate' ? skin(way, 'passIron', o.rgb, { at }) : made;
	const front = side > 0 ? 'l' : 'r';
	if (plain !== made) block(soup, axes, t, s, y, made, side > 0 ? 'fbudr' : 'fbudl');
	block(soup, axes, t, s, y, plain, (side > 0 ? 'r' : 'l') + (plain === made ? '' : front));
}

/** Guard stones at the feet of a mouth, worn round by three hundred years of hubs. */
function guards({ soup, axes, way, half }: Spot, end: 0 | 1): void {
	const rgb = pickOf(way, 31, [
		[128, 124, 116],
		[112, 110, 106],
		[140, 132, 118]
	] as Rgb[]);
	const made = skin(way, 'passStone', rgb);
	const out = end ? 1 : -1;
	const rings = [
		[-0.2, 0.23],
		[0.26, 0.2],
		[0.46, 0.155],
		[0.56, 0.085],
		[0.585, 0]
	] as const;
	const high = 0.86 + chance(way, 32) * 0.3;
	for (const side of [-1, 1]) {
		const foot = [axes.end(end, side * half) + out * 0.05, side * (half + 0.02)] as const;
		const spot = (i: number, k: number): V3 => {
			const [y, r] = rings[k]!;
			const a = (i / 8) * Math.PI * 2;
			return [foot[0] + Math.cos(a) * r, foot[1] + Math.sin(a) * r, y * high];
		};
		// Corners share their normals, so the stone looks round.
		const ids = rings.map(([, r], k) =>
			Array.from({ length: 9 }, (_, i) => {
				const a = (i / 8) * Math.PI * 2;
				const up = r < 0.01 ? 1 : k * 0.28;
				const long = Math.hypot(r < 0.01 ? 0 : 1, up);
				const n = axes.to(
					r < 0.01 ? 0 : Math.cos(a) / long,
					r < 0.01 ? 0 : Math.sin(a) / long,
					up / long
				);
				return soup.corner(axes.at(...spot(i, k)), n, i * 0.12, rings[k]![0] + 0.3, made);
			})
		);
		for (let k = 1; k < rings.length; k++)
			for (let i = 0; i < 8; i++) {
				const [p, q, r, u] = [ids[k - 1]![i]!, ids[k - 1]![i + 1]!, ids[k]![i + 1]!, ids[k]![i]!];
				soup.triangle(p, r, q);
				soup.triangle(p, u, r);
			}
	}
}

/** Number, lamp and sign around the mouth on the street. */
function outside({ soup, axes, way, half }: Spot): void {
	const face = axes.end(0, 0) - 0.08;
	const enamel = skin(way, 'passPlate', [30, 52, 110], {
		first: 2,
		size: [0.24, 0.19, Math.floor(chance(way, 33) * 15.99) / 10, 0]
	});
	const crown = way.high + Math.max(way.far - way.low, 0);
	if (way.depth === 1)
		block(
			soup,
			axes,
			[face - 0.012, face],
			[-half - 0.26, -half - 0.02],
			[1.98, 2.17],
			enamel,
			'b'
		);
	const iron = skin(way, 'passIron', IRON);
	if (chance(way, 34) < 0.62) {
		// An arm with a lantern over the arch, or a drum of milk glass.
		const y = crown + 0.17;
		rod(soup, axes, [face + 0.08, 0, y + 0.1], [face - 0.34, 0, y + 0.13], 0.014, iron);
		const glass = skin(way, 'passLamp', [226, 218, 196]);
		block(soup, axes, [face - 0.42, face - 0.26], [-0.08, 0.08], [y - 0.13, y + 0.1], glass);
		block(soup, axes, [face - 0.45, face - 0.23], [-0.11, 0.11], [y + 0.1, y + 0.14], iron);
	}
	if (chance(way, 35) > 0.5) return;
	const which = NAMES.length + Math.floor(chance(way, 36) * YARDS.length);
	const rgb = pickOf(way, 37, [
		[238, 234, 222],
		[34, 56, 48],
		[28, 40, 72],
		[120, 32, 28]
	] as Rgb[]);
	const y = Math.max(2.5, wingHigh(way) - 0.1);
	const [t0, t1, s] = [face - 0.92, face - 0.1, half + 0.2];
	const plate = skin(way, 'passPlate', rgb, { first: 1, size: [t1 - t0, 0.36, which / 10, 0] });
	// Read from both sides, it hangs out over the pavement.
	block(soup, axes, [t0, t1], [s - 0.012, s + 0.012], [y, y + 0.36], plate, 'fbud');
	rod(soup, axes, [face + 0.05, s, y + 0.42], [t0, s, y + 0.42], 0.012, iron);
	for (const t of [t0 + 0.08, t1 - 0.08])
		rod(soup, axes, [t, s, y + 0.35], [t, s, y + 0.42], 0.005, iron);
}

/** The first place from t on where so much of a wall is free of pillars. */
function clear(way: WayIn, t: number, wide: number): number {
	if (way.kind !== 'vault') return t;
	for (const at of ribsOf(way)) if (at + 0.2 > t && at - 0.2 < t + wide) t = at + 0.22;
	return t;
}

/** A bar of granite in the floor of each mouth, where the paving of the street ends. */
function sills({ soup, axes, way, half }: Spot): void {
	const made = skin(way, 'passStone', [132, 128, 118]);
	for (const end of [0, 1] as const) {
		const [out, t] = [end ? 1 : -1, axes.end(end, 0)];
		const [a, b] = [t + out * 0.16, t - out * 0.1];
		const range: Range = a < b ? [a, b] : [b, a];
		block(soup, axes, range, [-half + 0.03, half - 0.03], [-0.2, 0.024], made, 'dlr');
	}
}

/** The door to the stairs: a frame, a leaf with a pane, a step, a handle. */
function stairs(set: Spot, side: number, t: number): void {
	const { soup, axes, way, half } = set;
	const tone = pickOf(way, 51, [
		[104, 74, 50],
		[66, 78, 70],
		[142, 136, 122],
		[84, 52, 38]
	] as Rgb[]);
	hung(set, side, [t - 0.6, t + 0.6], [0, 2.3], 0.05, { stuff: 'passStone', rgb: washOf(way) });
	hung(set, side, [t - 0.48, t + 0.48], [0.13, 2.18], 0.065, { stuff: 'passWood', rgb: tone });
	for (const [a, b] of [
		[0.24, 1],
		[1.12, 2.06]
	] as const) {
		const pane = a > 1;
		hung(set, side, [t - 0.34, t + 0.34], [a, b], 0.075, {
			...(pane
				? { stuff: 'passLamp' as const, rgb: [116, 124, 122] as Rgb }
				: { stuff: 'passWood' as const, rgb: tone })
		});
	}
	hung(set, side, [t - 0.64, t + 0.64], [-0.02, 0.13], 0.3, {
		stuff: 'passStone',
		rgb: [132, 128, 120]
	});
	const s = side * (half - 0.12);
	const brass = skin(way, 'passIron', [168, 140, 78], { at: [t, s, 1.1] });
	rod(soup, axes, [t + 0.41, s, 1.08], [t + 0.28, s, 1.08], 0.011, brass);
	hung(set, side, [t + 0.36, t + 0.45], [0.98, 1.2], 0.075, {
		stuff: 'passIron',
		rgb: [168, 140, 78]
	});
}

/** The ends of a way whose corners have guard stones: an old gate always, others now and then. */
export function guarded(way: WayIn): (0 | 1)[] {
	if (way.kind === 'vault' || (way.kind === 'flat' && chance(way, 12) < 0.6)) return [0, 1];
	return chance(way, 38) < 0.3 ? [0] : [];
}

/** Metres in to the middle of the door to the stairs, null where the way is too short for one. */
function stairsAt(way: WayIn): number | null {
	if (way.length <= 5.4) return null;
	const wing = HINGE + way.wide / 2 + 0.12;
	return clear(way, Math.max(wing + 0.1, way.length * 0.42 - 0.65), 1.3) + 0.65;
}

/** Bicycles lean where the way to the yard leaves them room: metres in to the end of each. The
 * wall they lean on may end before the way does. */
export function bikesIn(axes: Axes): number[] {
	const { way } = axes;
	const door = stairsAt(way);
	const free = door === null ? HINGE + way.wide / 2 + 0.12 : door + 0.85;
	const end = Math.min(axes.end(1, way.wide / 2), way.length);
	const most = Math.min(
		Math.floor((way.length - free - 0.2) / 0.75),
		Math.floor(chance(way, 59) * 4)
	);
	if (way.wide < 2.5) return [];
	return Array.from({ length: Math.max(most, 0) }, (_, i) => free + 0.4 + i * 0.7).filter(
		(at) => at + 1.2 <= end
	);
}

/** Everything on the walls, as far as they are long enough for it. */
function walls(set: Spot, houses: Find): void {
	const { soup, axes, way, half } = set;
	const { length } = way;
	const wing = HINGE + half + 0.12;
	const bells = Math.max(3 + Math.floor(chance(way, 52) * 8), 4);
	const tall = 0.12 + bells * 0.036;
	hung(set, 1, [0.13, 0.31], [1.3, 1.3 + tall], 0.075, {
		stuff: 'passPlate',
		first: 4,
		rgb: chance(way, 53) < 0.5 ? [186, 158, 92] : [176, 178, 176]
	});
	// Letter boxes in whole ones, behind the left wing.
	let t = clear(way, wing, 0.9);
	const boxes = Math.min(Math.floor((length - t - 0.6) / 0.3), 2 + Math.floor(chance(way, 54) * 4));
	if (boxes > 1) {
		const rows = 2 + Math.floor(chance(way, 55) * 3);
		hung(set, -1, [t, t + boxes * 0.3], [1.72 - rows * 0.16, 1.72], 0.13, {
			stuff: 'passPlate',
			first: 3,
			rgb: pickOf(way, 56, [
				[150, 152, 150],
				[196, 192, 180],
				[98, 74, 54],
				[84, 92, 88]
			] as Rgb[])
		});
		t = clear(way, t + boxes * 0.3 + 0.25, 0.95);
	}
	if (length - t > 1.3 && chance(way, 57) < 0.75) {
		hung(set, -1, [t, t + 0.93], [1.12, 1.92], 0.045, {
			stuff: 'passPlate',
			first: 0,
			rgb: [70, 56, 40]
		});
		t += 1.2;
	}
	if (length - t > 1.1 && chance(way, 58) < 0.8)
		hung(set, -1, [length - 0.95, length - 0.45], [0.95, 1.65], 0.16, {
			stuff: 'passIron',
			rgb: [158, 160, 154]
		});
	const door = stairsAt(way);
	if (door !== null) stairs(set, 1, door);
	const floor = floorOf(axes, houses);
	for (const [i, at] of bikesIn(axes).entries()) {
		const rgb = [
			[42, 60, 92],
			[120, 34, 32],
			[40, 42, 44],
			[52, 84, 62],
			[188, 184, 172]
		] as Rgb[];
		const here = [at + 0.5, half - 0.3, 0.5] as const;
		const kit: Bike = {
			frame: skin(way, 'passIron', rgb[Math.floor(chance(way, 61 + i) * rgb.length)]!, {
				at: here
			}),
			dark: skin(way, 'passIron', [28, 28, 29], { at: here }),
			bright: skin(way, 'passIron', [176, 178, 180], { at: here })
		};
		const side = half - 0.27 - i * 0.1;
		const stand = [floor(at, side), floor(at + 1.04, side)] as const;
		bicycle(soup, axes, [at, side], 1, 0.17, kit, stand);
	}
}

/** All that is only worth its triangles for whoever stands near. */
export function furnish(soup: Soup, way: WayIn, houses: Find): void {
	const set: Spot = { soup, way, axes: new Axes(way, houses), half: way.wide / 2 };
	for (const end of guarded(way)) guards(set, end);
	outside(set);
	overhead(set);
	sills(set);
	walls(set, houses);
}
