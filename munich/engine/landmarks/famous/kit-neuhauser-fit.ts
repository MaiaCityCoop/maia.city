// What is fitted into the holes and onto the walls of the fronts in Neuhauser Strasse: the irons of
// church windows, roller blinds, the leaves of old doors, rain pipes.
import type { Clay, V2, V3 } from '../kit/clay';
import { lamplit, type Opening } from '../kit/openings';
import { lump } from '../kit/ornament';
import { box, lathe } from '../kit/shapes';
import { DARK, dim, GOLD, PANES, type Skin, skin } from '../kit/skins';

const CAME = skin('plain', 0x767a7b);
/** The lead of a church window as a fine grid: it turns the dark glass grey, as it does in truth. */
export function irons(c: Clay, o: Opening, deep: number): void {
	const z = -deep + 0.04;
	const strip = (x: number, y: number, w: number, h: number) =>
		box(c, [x, y, z], [w, h, 0.02], CAME, 'n e w up down');
	const n = Math.round(o.w / 0.36);
	const spring = o.h - (o.head === 'round' ? o.w / 2 : 0);
	for (let i = 1; i < n; i++) {
		const x = (i / n - 0.5) * o.w;
		const over = o.head === 'round' ? Math.sqrt(Math.max((o.w / 2) ** 2 - x * x, 0)) : 0;
		strip(o.x + x, o.y, i % 3 ? 0.045 : 0.08, spring + over - 0.03);
	}
	const rows = Math.round(spring / 0.5);
	for (let k = 1; k <= rows; k++) strip(o.x, o.y + (k * spring) / rows, o.w, k % 3 ? 0.045 : 0.08);
}

const CLOTH = skin('plaster', 0xcfc8b8);
/** A roller blind some way down; which windows have one follows from where they stand. */
export function blind(c: Clay, o: Opening, deep: number, share: number): void {
	const [x, y, z] = c.place([o.x, o.y, 0]);
	const v = Math.abs(Math.sin(x * 7.13 + y * 3.77 + z * 11.9) * 43758.5) % 1;
	if (v * 100 > share) return;
	const drop = o.h * (0.18 + ((v * 977) % 1) * 0.5);
	const [a, b, t] = [o.x - o.w / 2 + 0.06, o.x + o.w / 2 - 0.06, o.y + o.h];
	const back = -deep + 0.04;
	c.flat(
		[
			[a, t - drop, back],
			[b, t - drop, back],
			[b, t, back],
			[a, t, back]
		],
		CLOTH
	);
}

/** The two leaves of a big old door, with their panels, a wicket's handle and a dark joint. */
export function leaves(c: Clay, o: Opening, deep: number, wood: Skin): void {
	if (!c.detail) return;
	const z = -deep + 0.05;
	const high = o.h - (o.head === 'round' ? o.w / 2 : 0);
	box(c, [o.x, o.y, z], [0.07, o.h, 0.03], DARK, 'n up down');
	box(c, [o.x, o.y + high, z], [o.w, 0.14, 0.12], dim(wood, 0.75), 'n e w');
	for (const s of [-1, 1]) {
		const [x, w] = [o.x + (s * o.w) / 4, o.w * 0.34];
		for (const [t, h] of [
			[0.05, 0.2],
			[0.3, 0.3],
			[0.65, 0.29]
		] as const) {
			box(c, [x, o.y + high * t, z + 0.02], [w, high * h, 0.06], dim(wood, 1.25), 'n');
			box(
				c,
				[x, o.y + high * (t + 0.03), z + 0.05],
				[w * 0.76, high * (h - 0.06), 0.05],
				wood,
				'n'
			);
		}
	}
	lump(c, [o.x + 0.16, o.y + 1.1, z + 0.1], [0.035, 0.1, 0.05], dim(GOLD, 0.6), 6);
}

const PIPE = skin('copper', 0x4b4f48);
/** A rain pipe down a wall. */
export function pipe(c: Clay, x: number, y0: number, y1: number): void {
	if (!c.detail) return;
	box(c, [x, y0, 0.12], [0.13, y1 - y0, 0.13], PIPE, 'n up down');
	box(c, [x, y1 - 0.35, 0.17], [0.32, 0.35, 0.26], PIPE, 'n');
}

/** An upright oval light, `half` its width and height, in a frame of stone: laid onto the wall, its
 * glass dark and its frame deep enough to throw a shadow into it. */
export function oval(c: Clay, [x, y]: V2, half: V2, stone: Skin): void {
	if (!c.detail) {
		// From afar it is a dark spot with six corners.
		const hexagon = Array.from({ length: 6 }, (_, i): V3 => {
			const a = ((i + 0.5) / 6) * Math.PI * 2;
			return [x + Math.cos(a) * half[0] * 1.2, y + Math.sin(a) * half[1] * 1.12, 0.06];
		});
		c.flat(hexagon, dim(PANES, 0.5), { uv: hexagon.map((): V2 => [0.25, 0.3]) });
		return;
	}
	const n = 18;
	const at = (i: number, by: number, z: number): V3 => {
		const a = (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * (half[0] + by), y + Math.sin(a) * (half[1] + by), z];
	};
	const ring = Array.from({ length: n }, (_, i) => at(i, 0, 0.012));
	const hole = { x, y: y - half[1], w: half[0] * 2, h: half[1] * 2, head: 'flat' as const };
	c.flat(ring, lamplit(c, PANES, hole), {
		uv: ring.map(([px, py]): V2 => [(px - x) / 1.3 + 0.5, (py - hole.y) / 1.5]),
		shade: ring.map(() => 0.75)
	});
	for (let i = 0; i < n; i++) {
		const j = i + 1;
		c.flat([at(i, 0, 0.13), at(i, 0.17, 0.13), at(j, 0.17, 0.13), at(j, 0, 0.13)], stone);
		c.flat([at(i, 0, 0.012), at(i, 0, 0.13), at(j, 0, 0.13), at(j, 0, 0.012)], dim(stone, 0.7));
		c.flat([at(i, 0.17, 0.13), at(i, 0.17, 0), at(j, 0.17, 0), at(j, 0.17, 0.13)], stone);
	}
}

/** The foot of a wall, `proud` of it up to y1, broken where a door or a window reaches lower. */
export function plinth(
	c: Clay,
	w: number,
	y1: number,
	proud: number,
	stone: Skin,
	holes: readonly Opening[]
): void {
	const gaps = holes.filter((o) => c.detail && o.y < y1).sort((a, b) => a.x - b.x);
	const line = [0, ...gaps.flatMap((o) => [o.x - o.w / 2, o.x + o.w / 2]), w];
	for (let i = 0; i < line.length; i += 2) {
		const [a, b] = [line[i]!, line[i + 1]!];
		if (b - a > 0.05)
			box(c, [(a + b) / 2, -1.5, proud / 2], [b - a, y1 + 1.5, proud], stone, 'n down');
	}
}

const CLOTHES = [0x2e3440, 0x7a3b35, 0xb7a688, 0x46574c, 0x8a8f96, 0x1f2022, 0x9a6b3c];
const FIGURE = skin('plain', 0xb9a793);
/** Dressed figures without faces in a shop window, `n` of them, each always in the same clothes. */
export function dressed(c: Clay, [x, y, z]: V3, w: number, n: number): void {
	if (!c.detail) return;
	for (let i = 0; i < n; i++) {
		const [px, , pz] = c.place([x + i, 0, 0]);
		const v = Math.abs(Math.sin(px * 5.3 + pz * 9.1 + i) * 4375.8) % 1;
		const at: V3 = [x + ((i + 0.3 + v * 0.4) / n - 0.5) * w, y, z - v * 0.15];
		const [cloth, wide] = [skin('plain', CLOTHES[Math.floor(v * 7)]!), v > 0.5 ? 1 : 0.62];
		c.at(...at, 0, () => {
			const coat: V2[] = [
				[0.2 * wide, 0.3],
				[0.22 * wide, 0.7],
				[0.15, 1.05],
				[0.2, 1.4],
				[0.06, 1.5]
			];
			lathe(c, coat, cloth, { sides: 7 });
			lathe(
				c,
				[
					[0.05, 1.46],
					[0.09, 1.6],
					[0.08, 1.72],
					[0, 1.78]
				],
				FIGURE,
				{ sides: 7 }
			);
			for (const s of [-1, 1]) box(c, [s * 0.08, 0, 0], [0.08, 0.4, 0.1], FIGURE, 'up down');
		});
	}
}
