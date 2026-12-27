// A way's own axes: metres in from the street's mouth, metres right of the middle, metres over its
// floor. Whatever stands in a gateway is laid down in these and turned the right way round here.
import { face, type Spot } from '../../facades/frame';
import type { House } from '../../facades/houses';
import { bare, type Skin, type Soup, STUFF } from '../../facades/soup';
import { floorAt, onWay, type WayIn } from '../plan';

export type Range = readonly [number, number];
export type Rgb = Skin['rgb'];
type Stuff = keyof typeof STUFF;

export class Axes {
	readonly d: Spot;
	readonly r: Spot;
	private ends: readonly [number, number][];

	/** `houses` finds a house by its number: the walls at both mouths need not be square to the way. */
	constructor(
		readonly way: WayIn,
		houses?: (i: number) => House | undefined
	) {
		const [dx, dz] = way.dir;
		this.d = [dx, 0, dz];
		this.r = [-dz, 0, dx];
		this.ends = [way.outer, way.inner].map((mouth, i): [number, number] => {
			const level: [number, number] = [i ? way.length : 0, 0];
			const s = houses?.(mouth.house)?.rings.flat()[mouth.stretch];
			if (!s) return level;
			const [a, b] = [onWay(way, s.ax, s.az), onWay(way, s.bx, s.bz)];
			const slope = (b[0] - a[0]) / (b[1] - a[1]);
			return Math.abs(slope) < 0.7 ? [a[0] - a[1] * slope, slope] : level;
		});
	}

	/** Where the wall's face lies at one end (0 the street's, 1 the yard's), `s` right of the middle. */
	end(which: 0 | 1, s: number): number {
		const [at, slope] = this.ends[which]!;
		return at + slope * s;
	}

	at(t: number, s: number, y: number): Spot {
		const { way, d, r } = this;
		return [
			way.from[0] + d[0] * t + r[0] * s,
			floorAt(way, t) + y,
			way.from[1] + d[2] * t + r[2] * s
		];
	}

	/** A direction given the same way. */
	to(t: number, s: number, y: number): Spot {
		const { d, r } = this;
		return [d[0] * t + r[0] * s, y, d[2] * t + r[2] * s];
	}
}

const old = (way: WayIn) => (way.kind === 'vault' ? 2 : 0);
/** What a piece of a gateway is made of. `at` is where it hangs, for the light that reaches it;
 * without it the piece stands out in the open. */
export function skin(
	way: WayIn,
	stuff: Stuff,
	rgb: Rgb,
	o: { at?: readonly [t: number, s: number, y: number]; first?: number; size?: Skin['size'] } = {}
): Skin {
	const [t, s, y] = o.at ?? [0, 0, 0];
	const code = (v: number) => (v * 0.5 + 0.5) * 3;
	const own = stuff === 'passFloor' || stuff === 'passSide' || stuff === 'passOver';
	return {
		...bare(STUFF[stuff], way.seed, rgb),
		size: o.size ?? [0, 0, 0, 0],
		rows: [
			Math.round(Math.max(t, 0) * 10),
			Math.round(way.length * 10),
			way.high + Math.abs(way.far - way.low) / 2,
			way.wide
		],
		pane: [code(way.dir[0]), code(way.dir[1]), Math.max(s, -1.8) * 0.8 + 1.5, Math.max(y, 0) / 4],
		first: o.first ?? 0,
		flags: old(way) | (o.at || own ? 1 : 0)
	};
}

/** A flat piece with four corners, given in the way's axes and seen from `n`. */
export function flat(
	soup: Soup,
	axes: Axes,
	spots: readonly (readonly [number, number, number])[],
	n: readonly [number, number, number],
	made: Skin,
	uv: readonly (readonly [number, number])[]
): void {
	face(
		soup,
		spots.map((p) => axes.at(...p)),
		axes.to(...n),
		made,
		uv
	);
}

/** The six sides of a box: name, direction, and its corners by which end of t, s and y they take.
 * A sign reads from left to right for whoever stands before it. */
type End = 0 | 1;
type Side = readonly [
	name: string,
	n: readonly [number, number, number],
	corners: readonly (readonly [End, End, End])[]
];
const at = (list: string) =>
	list.split(' ').map((c) => [...c].map(Number) as unknown as readonly [End, End, End]);
const SIDES: readonly Side[] = [
	['f', [-1, 0, 0], at('000 010 011 001')],
	['b', [1, 0, 0], at('110 100 101 111')],
	['l', [0, -1, 0], at('100 000 001 101')],
	['r', [0, 1, 0], at('010 110 111 011')],
	['u', [0, 0, 1], at('001 101 111 011')],
	['d', [0, 0, -1], at('000 100 110 010')]
];

/** An upright box; the side that no one sees (its back at a wall) may be left out. */
export function block(
	soup: Soup,
	axes: Axes,
	t: Range,
	s: Range,
	y: Range,
	made: Skin,
	hidden: string = ''
): void {
	const [dt, ds, dy] = [t[1] - t[0], s[1] - s[0], y[1] - y[0]];
	for (const [name, n, corners] of SIDES) {
		if (hidden.includes(name)) continue;
		const wide = n[0] ? ds : dt;
		const high = n[2] ? ds : dy;
		flat(
			soup,
			axes,
			corners.map(([a, b, c]) => [t[a], s[b], y[c]] as const),
			n,
			made,
			[
				[0, 0],
				[wide, 0],
				[wide, high],
				[0, high]
			]
		);
	}
}
