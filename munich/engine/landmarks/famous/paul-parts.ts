// What the parts of St. Paul share: its stones, and the doors.
import type { Clay, V2 } from '../kit/clay';
import { type Opening, surround, wall } from '../kit/openings';
import { cornice } from '../kit/shapes';
import { OAK, skin } from '../kit/skins';
import { buttress, trim, wimperg } from './kit-churches';
import { frame } from './kit-gothic';
import { churchWall } from './kit-yonder';

/** Shell limestone from Ansbach, pale and warm, greyer where the rain runs. */
export const ASHLAR = skin('ashlar', 0xc4b69d);
export const STONE = skin('plain', 0xc6bba4);
export const TRACERY = skin('plain', 0xc9beaa);
/** Tracery and frame of a window as they show from afar. */
export const RIM = { skin: TRACERY, wide: 0.3 };
export const TILES = skin('tiles', 0x86544a);
/** The hoods of the towers are copper that has gone green. */
export const GREEN = skin('copper', 0x8fa696);

/** The low roofs of the aisles: duller, as seen from the air. */
export const SHEET = skin('copper', 0x708578);

/** A church door: two oak leaves deep in a pointed arch, under its own small gable. */
export function door(c: Clay, x: number, w: number, h: number, proud = 0.55): void {
	const o: Opening = { x, y: 0, w, h, head: 'point' };
	c.at(0, 0, proud, 0, () => {
		wall(
			c,
			[x - w * 0.95, -1.5, x + w * 0.95, h + 0.7],
			[{ ...o, fill: { through: true, deep: proud + 0.02 } }],
			STONE
		);
		surround(c, o, 0.25, 0.12, STONE, false);
		wimperg(c, [x - w * 0.95, x + w * 0.95], h + 0.7, w * 1.1, STONE, { buds: 3, eye: w * 0.16 });
	});
	for (const s of [-1, 1])
		c.along([x + s * w * 0.95, s < 0 ? 0 : proud], [x + s * w * 0.95, s < 0 ? proud : 0], 0, (l) =>
			wall(c, [0, -1.5, l, h + 0.7], [], STONE)
		);
	c.flat(
		[
			[x - w / 2, -1.5, 0.04],
			[x + w / 2, -1.5, 0.04],
			[x + w / 2, h, 0.04],
			[x - w / 2, h, 0.04]
		],
		OAK
	);
}

/** A stretch of wall with tall pointed windows between buttresses, from a to b on the plan. */
export function bays(
	c: Clay,
	a: V2,
	b: V2,
	n: number,
	[y0, y1]: readonly [number, number],
	window: { y: number; w: number; h: number; lights: number },
	steps: readonly (readonly [number, number])[] | null
): void {
	c.along(a, b, 0, (length) => {
		const bay = length / n;
		const holes = Array.from(
			{ length: n },
			(_, i): Opening => ({
				x: (i + 0.5) * bay,
				y: window.y,
				w: window.w,
				h: window.h,
				head: 'point'
			})
		);
		churchWall(
			c,
			[0, y0, length, y1],
			holes,
			ASHLAR,
			{
				lights: window.lights,
				bars: [0.5],
				tracery: window.lights > 1,
				frame: TRACERY,
				deep: 0.7,
				bar: 0.13
			},
			RIM
		);
		if (c.detail) for (const o of holes) frame(c, o, 0.28, 0.1, STONE, false);
		if (steps) for (let i = 0; i <= n; i++) buttress(c, i * bay, 1.1, steps, ASHLAR, STONE);
	});
}

/** A cornice along a wall from a to b. */
export const line = (c: Clay, a: V2, b: V2, y: number, out: number, h: number): void =>
	trim(c, [a, b], y, cornice(out, h), STONE, false);
