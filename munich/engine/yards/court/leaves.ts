// Whatever is thin and moves in the wind: ivy and wild wine on the walls, ferns, shrubs, potted
// oleanders, fallen leaves, washing on a line. All are cards of one pile and one draw.
import type { V3 } from '../../lake/seehaus/mould';
import { chance } from '../../people/random';
import type { Layer } from './climb';
import type { Pile } from './heap';
import { tone } from './heap';
import { LEAF } from './skins';

const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const by = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: V3): V3 => by(a, 1 / (Math.hypot(...a) || 1));
export type Kind = keyof typeof LEAF;

export class Leaves {
	private readonly p: number[] = [];
	private readonly n: number[] = [];
	private readonly uv: number[] = [];
	private readonly c: number[] = [];
	private readonly leaf: number[] = [];
	private readonly index: number[] = [];
	private dice = 0;

	constructor(private readonly seed: number) {}
	/** The next steady number in 0..1. */
	next(): number {
		return chance(Math.floor(this.seed * 1e6), ++this.dice);
	}

	/** One card: its middle, half its width and half its height as arrows, and how it is lit. */
	card(at: V3, right: V3, up: V3, n: V3, kind: Kind, tint: V3, sway = 0.5): void {
		const first = this.p.length / 3;
		const own = this.next();
		for (const [u, v] of [
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1]
		] as const) {
			this.p.push(...add(add(at, right, u), up, v));
			this.n.push(...n);
			this.uv.push(u, v);
			this.c.push(...tint);
			this.leaf.push(LEAF[kind], v > 0 || kind === 'cloth' ? sway : sway * 0.2, own);
		}
		this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
	}

	/** One layer of climbing leaves on a wall. The plant tells how thick it is at a place, and how
	 * large a card may be there. */
	climb(
		place: (u: number, y: number, out: number) => V3,
		n: V3,
		kind: 'ivy' | 'wine',
		[u0, u1, y0, y1]: readonly [number, number, number, number],
		{ step, size: [least, more], out: [near, far], tone: light, share, from }: Layer,
		plant: {
			thick: (u: number, y: number) => number;
			fits: (u: number, y: number, size: number) => number;
		}
	): void {
		const greens = kind === 'ivy' ? [0x476e3c, 0x5f874d, 0x3a5933] : [0x4e7634, 0x688c3b, 0x3d642c];
		const side = unit(cross([0, 1, 0], n));
		const seen = kind === 'ivy' ? 'ivy' : 'wine';
		const lump = (u: number, y: number) =>
			0.5 + 0.3 * Math.sin(u * 2.9 + y * 1.3 + this.seed * 9) + 0.2 * Math.sin(y * 3.7 - u * 1.9);
		for (let y = y0; y < y1; y += step)
			for (let u = u0; u < u1; u += step) {
				const wish = least + more * this.next();
				const [a, b] = [u + (this.next() - 0.5) * step, y + (this.next() - 0.5) * step];
				const [luck, own] = [this.next(), this.next()];
				const there = plant.thick(a, b);
				if (there <= from || luck > share * Math.min(there * 1.6, 1)) continue;
				const size = plant.fits(a, b, wish);
				if (!size) continue;
				// In a corner it keeps close to its own wall: the other one may have a window there.
				const most = 0.02 + 0.4 * Math.min(a - u0, u1 - a);
				const grew = near + far * lump(a, b) * Math.min(there * 1.4, 1) * (0.4 + 0.6 * own);
				const out = Math.min(grew, most);
				// The ground lies flat on the wall; shoots lean out and nod.
				const loose = Math.min(near * 9, 1);
				const tip = (this.next() - 0.5) * 1.1 * loose;
				// Every card is turned a little, or its leaves would stand in rows.
				const roll = (this.next() - 0.5) * 1.3;
				const [c, d] = [Math.cos(roll), Math.sin(roll)];
				const flat = add(by(side, c), [0, 1, 0], d);
				const right = unit(add(flat, n, tip));
				const nod = (this.next() * 0.6 - 0.45) * loose;
				const up = unit(add(add(by(side, -d), [0, 1, 0], c), n, nod));
				const lit = unit(add(add(n, side, tip * 0.8), [0, 1, 0], 0.35 + this.next() * 0.3));
				const hue = tone(greens[Math.floor(this.next() * 3)]!, light * (0.7 + 0.45 * lump(a, b)));
				const card = near < 0.04 ? (kind === 'ivy' ? 'ground' : 'wineGround') : seen;
				this.card(place(a, b, out), by(right, size), by(up, size), lit, card, hue, 0.35 * loose);
			}
	}

	/** Fronds that rise from one foot and bow over. */
	fern(at: V3, size: number): void {
		const turn = this.next() * 6.28;
		for (let k = 0; k < 9; k++) {
			const a = turn + (k / 9) * 6.28 + this.next() * 0.4;
			const out: V3 = [Math.cos(a), 0, Math.sin(a)];
			const long = size * (0.7 + 0.5 * this.next());
			const up = unit(add([0, 0.75, 0], out, 0.85));
			const side = cross(out, [0, 1, 0]);
			const middle = add(at, up, long * 0.5);
			this.card(
				middle,
				by(side, long * 0.2),
				by(up, long * 0.5),
				unit(add([0, 1, 0], out, 0.4)),
				'fern',
				tone(0x47682f, 0.8 + 0.5 * this.next()),
				0.5
			);
		}
	}

	/** A round bush of cards that all look outwards; `bloom` is the colour of its flowers. */
	bush(at: V3, wide: number, tall: number, hex: number, bloom?: number): void {
		const count = Math.round(16 + wide * tall * 46);
		for (let k = 0; k < count; k++) {
			const [a, b] = [this.next() * 6.28, this.next()];
			const y = 1 - 2 * b;
			const flat = Math.sqrt(1 - y * y);
			const out: V3 = [Math.cos(a) * flat, y, Math.sin(a) * flat];
			const deep = 0.55 + 0.45 * Math.sqrt(this.next());
			const spot: V3 = [
				at[0] + out[0] * wide * 0.5 * deep,
				at[1] + tall * (0.5 + 0.5 * y * deep),
				at[2] + out[2] * wide * 0.5 * deep
			];
			const side = unit(cross([0.1, 1, 0.05], out));
			const up = unit(add(cross(out, side), out, 0.5));
			const size = 0.13 + 0.06 * this.next();
			const flower = bloom !== undefined && deep > 0.8 && this.next() < 0.22;
			const light = 0.45 + 0.6 * deep * (0.6 + 0.4 * y);
			this.card(
				spot,
				by(side, size),
				by(up, size),
				unit(add(out, [0, 1, 0], 0.4)),
				flower ? 'bloom' : 'shrub',
				tone(flower ? bloom : hex, light),
				0.6
			);
		}
	}

	/** Leaves on the floor, the few one sees one by one. */
	fallen(at: V3, spread: number, count: number): void {
		for (let k = 0; k < count; k++) {
			const [a, r] = [this.next() * 6.28, spread * this.next() ** 0.7];
			const turn = this.next() * 6.28;
			const size = 0.035 + 0.035 * this.next();
			const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size];
			const curl = (this.next() - 0.3) * size;
			const hue = [0x9a5a1c, 0xb98a2a, 0x6b3a1c, 0x8a3016][Math.floor(this.next() * 4)]!;
			this.card(
				[at[0] + Math.cos(a) * r, at[1] + 0.02 + this.next() * 0.03, at[2] + Math.sin(a) * r],
				[c, curl, s],
				[-s, 0.004, c],
				[0, 1, 0],
				'fallen',
				tone(hue),
				0
			);
		}
	}

	/** Washing between two points of a line: it hangs in soft folds from its pegs. */
	washing(a: V3, b: V3): void {
		const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
		const t: V3 = [(b[0] - a[0]) / long, 0, (b[2] - a[2]) / long];
		const n: V3 = [-t[2], 0, t[0]];
		const hues = [0xd8d8d2, 0x9fb3c4, 0xb4544a, 0xe3dcc6, 0x51647a, 0x7f9a80, 0x2c2e36, 0xd9b45a];
		for (let u = 0.15; u < long - 0.4; ) {
			const wide = 0.3 + 0.5 * this.next();
			if (this.next() < 0.18) {
				u += wide;
				continue;
			}
			const high = wide > 0.6 ? 0.95 : 0.45 + 0.3 * this.next();
			const hue = tone(hues[Math.floor(this.next() * hues.length)]!);
			const folds = 4;
			for (let k = 0; k < folds; k++) {
				const [h0, h1] = [k, k + 1].map((i) => Math.sin(i * 1.9 + u * 7) * 0.025);
				const across = wide / folds;
				const middle = add(add(a, t, u + across * (k + 0.5)), n, (h0! + h1!) / 2);
				const sag = -0.06 * Math.sin(((u + across * k) / long) * Math.PI);
				const right = unit(add(by(t, across), n, h1! - h0!));
				this.card(
					[middle[0], a[1] + sag - high / 2, middle[2]],
					by(right, across / 2 + 0.002),
					[0, high / 2, 0],
					unit(add(n, t, (h0! - h1!) * 9)),
					'cloth',
					by(hue, 0.9 + 0.1 * (k % 2)),
					0.8
				);
			}
			u += wide + 0.06;
		}
	}

	pile(): Pile {
		const f = (data: number[], size: number) => ({ data: new Float32Array(data), size });
		return {
			at: {
				position: f(this.p, 3),
				normal: f(this.n, 3),
				uv: f(this.uv, 2),
				color: f(this.c, 3),
				aLeaf: f(this.leaf, 3)
			},
			index: new Uint32Array(this.index)
		};
	}
}
