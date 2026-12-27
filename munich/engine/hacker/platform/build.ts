// The platform itself: slabs with the white line and the ribbed strip along both edges, roofs on
// steel trees, the stairs to the bridge, the lift, benches, bins and boards.
import type { HeightAt } from '../../../city/height';
import { RAIL } from '../field/tracks';
import { Form, type Stuff, type V3 } from '../kit/form';
import { at, EDGE, level } from '../plan';
import { CONCRETE, KERBSTONE, LIGHT } from '../bridge/paint';
import { edges, ENDS, HIGH, LIFT, OPEN, ROOFS, STAIRS, type Stair } from './plan';

const SLAB: Stuff = { kind: 'concrete', colour: 0x8f8c86, rough: 0.9 };
const LINE: Stuff = { kind: 'plain', colour: 0xd9d8d2, rough: 0.7 };
const STEEL: Stuff = { kind: 'plain', colour: 0x4d5a63, rough: 0.45 };
const ROOF: Stuff = { kind: 'sheet', colour: 0x9ca1a1, rough: 0.5 };
const UNDER: Stuff = { kind: 'plain', colour: 0xc9cac4, rough: 0.6 };
const CEILING: Stuff = { kind: 'plain', colour: 0xf1f1ec, rough: 0.8 };
const BOARD: Stuff = { kind: 'plain', colour: 0x1d3f7d, rough: 0.35 };
const PANEL: Stuff = { kind: 'plain', colour: 0x9fb1b8, rough: 0.12 };
const WOOD: Stuff = { kind: 'wood', colour: 0x8a6a48, rough: 0.7 };
const ZINC: Stuff = { kind: 'plain', colour: 0x9a9f9f, rough: 0.35 };
const DARK: Stuff = { kind: 'plain', colour: 0x2b2e31, rough: 0.5 };

/** Metres from the bridge's edge to the lamp under a stair's roof. */
const LAMP = 1.8;

/** Where the lamps under the roofs and on the masts burn, for the light at night. */
export function platformLamps(land: HeightAt): V3[] {
	const platform = new Platform(land);
	const out: V3[] = [];
	for (let t = ENDS.from + 14; t < ENDS.to; t += 12) {
		if (Math.abs(t) < 9) continue;
		const [a, b] = edges(t);
		const [x, z] = at((a + b) / 2, t);
		out.push([x, platform.top(t) + (ROOFS.some(([p, q]) => t > p && t < q) ? 3.3 : 5), z]);
	}
	for (const { side, from, to } of STAIRS) {
		const mid = (from + to) / 2;
		const [x, z] = at(mid, side * (EDGE + LAMP));
		out.push([x, level(mid) + 2.6, z]);
	}
	return out;
}

export class Platform {
	private form = new Form();
	constructor(private readonly land: HeightAt) {}

	/** Height of the platform `t` metres beside the bridge. */
	readonly top = (t: number): number => {
		const [a, b] = edges(t);
		return this.land(...at((a + b) / 2, t)) + RAIL + HIGH;
	};
	private readonly place = ([s, y, t]: V3): V3 => {
		const [x, z] = at(s, t);
		return [x, y, z];
	};

	build(form: Form, fine = true): void {
		this.form = form;
		form.place = this.place;
		this.slabs(fine);
		for (const [from, to] of ROOFS) this.roof(from, to);
		for (const stair of STAIRS) this.stair(stair, fine);
		this.lift();
		if (fine) this.things();
		form.place = null;
	}

	private slabs(fine: boolean): void {
		const f = this.form;
		const step = fine ? 4 : 12;
		for (let t = ENDS.from; t < ENDS.to; t += step) {
			const u = Math.min(t + step, ENDS.to);
			const [[a0, b0], [a1, b1]] = [edges(t), edges(u)];
			const [y0, y1] = [this.top(t), this.top(u)];
			// Strips from the southern edge to the northern: kerb, line, ribbed strip, slabs.
			const cuts: [number, Stuff][] = [
				[0, KERBSTONE],
				[0.32, SLAB],
				[0.86, LINE],
				[1.0, CONCRETE],
				[1.3, SLAB]
			];
			const strip = (d0: number, d1: number, stuff: Stuff, north: boolean) => {
				const s = (a: number, b: number, d: number) => (north ? b - d : a + d);
				const [p, q] = north ? [d1, d0] : [d0, d1];
				f.of(stuff).quad(
					[s(a0, b0, p), y0, t],
					[s(a1, b1, p), y1, u],
					[s(a1, b1, q), y1, u],
					[s(a0, b0, q), y0, t],
					[
						[t, p],
						[u, p],
						[u, q],
						[t, q]
					]
				);
			};
			for (const north of [false, true])
				cuts.forEach(([d, stuff], i) => strip(d, cuts[i + 1]?.[0] ?? (b0 - a0) / 2, stuff, north));
			// Its side towards the track, with the shadow gap under the kerb.
			for (const [s0, s1, way] of [
				[a0, a1, -1],
				[b0, b1, 1]
			] as const) {
				const low = [y0 - HIGH - 0.5, y1 - HIGH - 0.5] as const;
				const face = (d: number, h0: number, h1: number, l0: number, l1: number) => {
					const four: V3[] = [
						[s0 - way * d, l0, t],
						[s1 - way * d, l1, u],
						[s1 - way * d, h1, u],
						[s0 - way * d, h0, t]
					];
					if (way > 0) f.quad(four[1]!, four[0]!, four[3]!, four[2]!);
					else f.quad(four[0]!, four[1]!, four[2]!, four[3]!);
				};
				f.of(KERBSTONE);
				face(0, y0, y1, y0 - 0.16, y1 - 0.16);
				f.shade = 0.55;
				f.of(CONCRETE);
				face(0.14, y0 - 0.16, y1 - 0.16, ...low);
				f.shade = 1;
			}
		}
	}

	/** A roof on a row of steel trees: a spine, ribs to both sides, sheets on top. */
	private roof(from: number, to: number): void {
		const f = this.form;
		const n = Math.round((to - from) / 8);
		for (let i = 0; i < n; i++) {
			const [t, u] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
			const [a, b] = edges((t + u) / 2);
			const mid = (a + b) / 2;
			const y = this.top((t + u) / 2) + 3.5;
			const [w0, w1] = [a + 0.35, b - 0.35];
			// Both halves fall towards the spine, where the water runs off.
			for (const [s0, s1] of [
				[w0, mid],
				[mid, w1]
			] as const) {
				const [h0, h1] = s0 === mid ? [y, y + 0.38] : [y + 0.38, y];
				f.of(ROOF).quad(
					[s0, h0 + 0.14, t],
					[s0, h0 + 0.14, u],
					[s1, h1 + 0.14, u],
					[s1, h1 + 0.14, t],
					[
						[t, 0],
						[u, 0],
						[u, 4.6],
						[t, 4.6]
					]
				);
				f.of(UNDER).quad([s0, h0, t], [s1, h1, t], [s1, h1, u], [s0, h0, u]);
			}
			f.of(STEEL);
			f.box([w0 - 0.05, y + 0.3, t], [w0, y + 0.58, u]);
			f.box([w1, y + 0.3, t], [w1 + 0.05, y + 0.58, u]);
			f.box([mid - 0.12, y - 0.24, t], [mid + 0.12, y, u]);
			const c = (t + u) / 2;
			const foot = y - 3.5;
			f.rod(
				[
					[mid, foot, c],
					[mid, y - 0.1, c]
				],
				0.11,
				10
			);
			for (const way of [-1, 1])
				f.bar([mid, y - 0.55, c], [mid + way * 3.6, y + 0.2, c], [0, 0, 1], 0.1, 0.16);
			f.of(LIGHT);
			for (const way of [-1, 1])
				f.box(
					[mid + way * 2.2 - 0.06, y + 0.06, c - 1.2],
					[mid + way * 2.2 + 0.06, y + 0.14, c + 1.2],
					't'
				);
		}
	}

	private stair(stair: Stair, fine: boolean): void {
		const { side, from, to, top, foot } = stair;
		const f = this.form;
		const high = level((from + to) / 2);
		const low = this.top(side * foot);
		const n = Math.round((high - low) / 0.165);
		const t = (i: number) => side * (top + ((foot - top) * i) / n);
		const y = (i: number) => high + ((low - high) * i) / n;
		f.of(SLAB);
		for (let i = 0; i < n; i++) {
			const [a, b] = [Math.min(t(i), t(i + 1)), Math.max(t(i), t(i + 1))];
			f.box([from, y(i + 1) - 0.2, a], [to, y(i + 1), b], 'ewb');
		}
		// The landing, and the strings that carry the steps.
		const [a, b] = [Math.min(side * EDGE, side * top), Math.max(side * EDGE, side * top)];
		f.box([from - 0.1, high - 0.24, a], [to + 0.1, high, b]);
		f.of(STEEL);
		for (const s of [from - 0.06, to + 0.06]) {
			f.bar([s, high - 0.2, t(0)], [s, low - 0.05, t(n)], [0, 1, 0], 0.42, 0.06);
			f.rod(
				[
					[s, high + 1.05, side * EDGE],
					[s, high + 1.05, t(0)],
					[s, low + 1.05, t(n)]
				],
				0.028,
				6
			);
			for (let i = 0; i <= n; i += 8)
				f.bar([s, y(i), t(i)], [s, y(i) + 1.05, t(i)], [0, 0, 1], 0.05, 0.05);
			// Panes along the stair and a roof over it, on thin posts.
			f.of(PANEL);
			f.bar([s, high + 0.55, t(0)], [s, low + 0.55, t(n)], [0, 1, 0], 0.7, 0.012);
			// The landing is closed in the same way, up to the bridge's own railing.
			const [edge, out] = [side * (EDGE + 0.03), side * (EDGE + 0.09)];
			f.bar([s, high + 0.57, out], [s, high + 0.57, t(0)], [0, 1, 0], 0.76, 0.012);
			f.of(STEEL);
			f.bar([s, high + 0.13, edge], [s, high + 0.13, t(0)], [0, 1, 0], 0.05, 0.04);
			for (const post of [edge, (edge + t(0)) / 2])
				f.bar([s, high - 0.02, post], [s, high + 1.07, post], [0, 0, 1], 0.05, 0.05);
			if (fine)
				for (let i = 0; i <= n; i += 11)
					f.bar([s, y(i), t(i)], [s, y(i) + 2.75, t(i)], [0, 0, 1], 0.09, 0.09);
		}
		this.cover(stair, [high, low], [t(0), t(n)]);
	}

	/** The roof over a stair: sheets on top, a pale ceiling with one lamp below. */
	private cover(
		{ side, from, to }: Stair,
		[high, low]: readonly [number, number],
		[top, foot]: readonly [number, number]
	): void {
		const f = this.form;
		const mid = (from + to) / 2;
		const wide = to - from + 0.7;
		const sheet = (up: number, w: number, thick: number) => {
			f.bar([mid, high + up, side * (EDGE + 0.6)], [mid, high + up, top], [1, 0, 0], w, thick);
			f.bar([mid, high + up, top], [mid, low + up, foot], [1, 0, 0], w, thick);
		};
		f.of(ROOF);
		sheet(2.8, wide, 0.1);
		f.of(CEILING);
		sheet(2.73, wide - 0.16, 0.02);
		const lamp = side * (EDGE + LAMP);
		f.of(LIGHT).box(
			[mid - 0.6, high + 2.62, lamp - 0.07],
			[mid + 0.6, high + 2.7, lamp + 0.07],
			't'
		);
	}

	private lift(): void {
		const f = this.form;
		const { s, t, half } = LIFT;
		const [low, high] = [this.top(t), level(s) + 3.2];
		f.of(PANEL).box([s - half, low, t - half], [s + half, high, t + half], 'b');
		f.of(STEEL);
		for (const [a, b] of [
			[-1, -1],
			[-1, 1],
			[1, -1],
			[1, 1]
		] as const)
			f.box(
				[s + a * half - 0.07, low, t + b * half - 0.07],
				[s + a * half + 0.07, high + 0.1, t + b * half + 0.07]
			);
		for (let y = low; y < high + 0.1; y += 2.3)
			f.box([s - half - 0.05, y, t - half - 0.05], [s + half + 0.05, y + 0.12, t + half + 0.05]);
		f.of(DARK).box([s - 0.55, level(s), t - half - 0.03], [s + 0.55, level(s) + 2.1, t - half]);
		f.of(SLAB).box([OPEN[1]!.from, level(s) - 0.24, EDGE], [LIFT.s + 2, level(s), t - half]);
	}

	/** Benches, bins, boards with the name in white on blue that is too worn to read. */
	private things(): void {
		const f = this.form;
		for (let t = ENDS.from + 9, i = 0; t < ENDS.to - 6; t += 12, i++) {
			if (Math.abs(t) < 27) continue;
			const [a, b] = edges(t);
			const [mid, y] = [(a + b) / 2, this.top(t)];
			if (i % 3 !== 2)
				for (const way of [-1, 1]) {
					f.of(WOOD);
					for (const d of [0.32, 0.45, 0.58])
						f.box(
							[mid + way * d - 0.05, y + 0.42, t - 0.95],
							[mid + way * d + 0.05, y + 0.46, t + 0.95]
						);
					for (const h of [0.6, 0.76])
						f.box(
							[mid + way * 0.22 - 0.015, y + h, t - 0.95],
							[mid + way * 0.22 + 0.015, y + h + 0.1, t + 0.95]
						);
					f.of(STEEL);
					for (const e of [-0.8, 0.8])
						f.box([mid + way * 0.2, y, t + e - 0.03], [mid + way * 0.5, y + 0.42, t + e + 0.03]);
				}
			else {
				f.of(BOARD).box([mid - 1.3, y + 2.35, t - 0.04], [mid + 1.3, y + 2.85, t + 0.04]);
				f.of(STEEL);
				for (const e of [-1.1, 1.1])
					f.rod(
						[
							[mid + e, y, t],
							[mid + e, y + 2.9, t]
						],
						0.04,
						6
					);
			}
			this.bin(mid + 1.6, y, t + 2);
			if (t > -28 || t < -77) this.mast(mid, y, t + 5);
		}
	}

	/** Three steel boxes side by side, one for each kind of rubbish, with a dark mouth each. */
	private bin(s: number, y: number, t: number): void {
		const f = this.form;
		f.of(DARK).box([s + 0.04, y, t + 0.06], [s + 0.32, y + 0.12, t + 0.98]);
		[0x2f5fa0, 0xc79a1c, 0x5a5f63].forEach((colour, i) => {
			const a = t + 0.03 + i * 0.34;
			f.of(ZINC).box([s, y + 0.12, a], [s + 0.36, y + 1.0, a + 0.31]);
			for (const [p, q] of [
				[-0.006, 0],
				[0.36, 0.366]
			] as const) {
				f.of(DARK).box([s + p, y + 0.76, a + 0.05], [s + q, y + 0.9, a + 0.26]);
				f.of({ kind: 'plain', colour, rough: 0.4 });
				f.box([s + p, y + 0.93, a + 0.02], [s + q, y + 0.98, a + 0.29]);
			}
		});
	}

	/** Beyond the roofs lamps stand on masts. */
	private mast(s: number, y: number, t: number): void {
		const f = this.form;
		if (t > 26 && t < 64) return;
		f.of(STEEL).rod(
			[
				[s, y, t],
				[s, y + 5.2, t]
			],
			0.05,
			8
		);
		f.box([s - 0.7, y + 5.1, t - 0.08], [s + 0.7, y + 5.2, t + 0.08]);
		f.of(LIGHT).box([s - 0.66, y + 5.07, t - 0.06], [s + 0.66, y + 5.11, t + 0.06], 't');
	}
}
