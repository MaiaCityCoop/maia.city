// The Prinzregentenstraße crosses the Eisbach on a tunnel, so there is no deck to draw: only the
// mouth the water shoots out of, right behind the wave, with the parapet people lean on all day
// to watch. The mouth's place and width are the map's, its face is by eye.
import type { HeightAt } from '../../city/height';
import type { V2 } from '../landmarks/kit/clay';
import { Clay } from '../landmarks/kit/clay';
import { sheet } from '../landmarks/kit/openings';
import { box, moulding } from '../landmarks/kit/shapes';
import { dim, skin } from '../landmarks/kit/skins';
import { still, waterAt } from '../water/surface';
import { soaked } from './bridges/rail';

/** West and east end of the mouth as one looks at it from the wave, up the stream. */
export const MOUTH: readonly [V2, V2] = [
	[905.2, -670],
	[916.5, -666.3]
];
const STONE = skin('ashlar', 0xaea48e);
const CUT = skin('plain', 0xb7ad97);
/** Metres the walls go on to either side, holding back the banks. */
const WING = 7;
const DEEP = 9;

export function mouth(land: HeightAt, detail: 0 | 1): Clay {
	const c = new Clay(detail);
	const [[ax, az], [bx, bz]] = MOUTH;
	const mid: V2 = [(ax + bx) / 2, (az + bz) / 2];
	// The street behind it lies higher than the baked bank, which the water has cut into.
	const street = land(mid[0] - 2, mid[1] + 6);
	// Asked a little way out, where the surface is calm and nobody surfs.
	const water = waterAt(mid[0] + 1.2, mid[1] - 4, 0, still())?.level ?? street - 1.6;
	c.flood = { ground: water, reach: 7, level: 0.5 };
	// Seen from the wave the stream comes towards one, so the wall's frame runs from east to west.
	c.along([bx, bz], [ax, az], 0, (w) => {
		const [half, crown] = [w / 2 - 0.55, street - 0.62];
		const n = detail ? 24 : 8;
		const spring = Math.max(water + 0.35, crown - 1.7);
		const arc = Array.from({ length: n + 1 }, (_, i): V2 => {
			const a = (i / n) * Math.PI;
			return [w / 2 - Math.cos(a) * half, spring + Math.sin(a) ** 0.8 * (crown - spring)];
		});
		const foot = water - 3;
		const top = street - 0.1;
		const edge: V2[] = [
			[-WING, foot],
			[w / 2 - half, foot],
			...arc,
			[w / 2 + half, foot],
			[w + WING, foot],
			[w + WING, top],
			[-WING, top]
		];
		sheet(c, edge, [], STONE);
		tunnel(c, [[w / 2 - half, foot], ...arc, [w / 2 + half, foot]]);
		if (detail) stains(c, w, water);
		// The band at the street's height, and the wall everybody leans on.
		box(c, [w / 2, street - 0.42, 0.05], [w + 2 * WING, 0.42, 0.34], CUT, 'n');
		box(c, [w / 2, street, -0.22], [w + 2 * WING, 0.84, 0.44], STONE);
		moulding(
			c,
			[
				[-WING, 0.06],
				[w + WING, 0.06],
				[w + WING, -0.5],
				[-WING, -0.5]
			],
			street + 0.84,
			[
				[0, 0],
				[0.05, 0.04],
				[0.05, 0.16],
				[-0.1, 0.2]
			],
			CUT
		);
		box(c, [w / 2, street + 1.02, -0.22], [w + 2 * WING, 0.02, 0.36], CUT);
	});
	return c;
}

/** The first metres of the vault, soon black: nobody sees where it comes from. */
function tunnel(c: Clay, ring: readonly V2[]): void {
	const wet = soaked(STONE);
	for (let i = 0; i + 1 < ring.length; i++) {
		const [[x0, y0], [x1, y1]] = [ring[i]!, ring[i + 1]!];
		c.flat(
			[
				[x0, y0, 0],
				[x0, y0, -DEEP],
				[x1, y1, -DEEP],
				[x1, y1, 0]
			],
			wet,
			{ shade: [0.8, 0.02, 0.02, 0.8] }
		);
	}
	c.flat(
		ring.map(([x, y]) => [x, y, -DEEP] as const).map(([x, y, z]) => [x, y, z]),
		dim(wet, 0.02)
	);
}

/** A dark band where spray and algae sit, on both sides of the mouth. */
function stains(c: Clay, w: number, water: number): void {
	for (const [x0, x1] of [
		[-WING, 0.5],
		[w - 0.5, w + WING]
	] as const)
		box(c, [(x0 + x1) / 2, water - 3, 0.015], [x1 - x0, 3.45, 0.03], soaked(STONE), 'n down');
}
