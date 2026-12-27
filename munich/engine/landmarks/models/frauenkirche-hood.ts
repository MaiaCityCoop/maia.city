// The copper hoods of the Frauenkirche's towers, with the lantern and the ball on top.
import type { Clay, V2, V3 } from '../kit/clay';
import { wall } from '../kit/openings';
import { finial, limb } from '../kit/ornament';
import { lathe, polygon } from '../kit/shapes';
import { COPPER, DARK, GOLD } from '../kit/skins';

/** Metres from the middle and up, from the last cornice to the lantern. */
const HOOD: V2[] = [
	[8.1, 82.3],
	[7.75, 82.9],
	[7.95, 84.4],
	[7.8, 86.2],
	[7.2, 87.9],
	[6.1, 89.4],
	[4.6, 90.5],
	[3.1, 91.2],
	[2.35, 91.9],
	[2.5, 92.2]
];

export function hood(c: Clay, top: number): void {
	const sides = c.detail ? 32 : 12;
	// Its rim runs in under the lantern, which is narrower than the opening.
	const rim: V2 = [1.8, 92.2];
	lathe(c, [...(c.detail ? HOOD : HOOD.slice(0, -1)), rim], COPPER, { sides });
	if (c.detail)
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
			for (let k = 1; k + 2 < HOOD.length; k++) {
				const at = ([r, y]: V2): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
				limb(c, at(HOOD[k]!), at(HOOD[k + 1]!), 0.16, COPPER, 1);
			}
		}
	const lamp = polygon(8, 1.95, Math.PI / 8);
	lamp.forEach((a, i) =>
		c.along(a, lamp[(i + 1) % 8]!, 92.2, (w) =>
			wall(c, [0, 0, w, 2.7], [{ x: w / 2, y: 0.4, w: w * 0.55, h: 1.9, head: 'round' }], COPPER, {
				glass: DARK,
				deep: 0.25
			})
		)
	);
	const cap: V2[] = [
		[2.45, 94.8],
		[2.4, 95.2],
		[2.1, 95.9],
		[1.3, 96.6],
		[0.5, 97.1],
		[0.16, 97.5]
	];
	lathe(c, cap, COPPER, { sides: c.detail ? 16 : 8 });
	finial(c, [0, 97.3, 0], 0.36, top - 97.95, GOLD);
}
