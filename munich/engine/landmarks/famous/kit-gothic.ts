// Gothic of the 19th century: light corner spikes for towers that carry dozens of them, and church
// doors that step back into the wall, arch behind arch.
import type { Clay, V2, V3 } from '../kit/clay';
import { jamb, type Opening, outline, sheet, surround } from '../kit/openings';
import { limb } from '../kit/ornament';
import { box, prism, rectangle } from '../kit/shapes';
import { OAK, type Skin } from '../kit/skins';

/** Raised stone around an opening, for whoever stands near. */
export const frame: typeof surround = (c, ...how) => {
	if (c.detail) surround(c, ...how);
};

/**
 * A corner spike `h` high on a foot `w` wide: a shaft, four small gables and a thin roof with a few
 * leaves. A third of the triangles of kit/ornament's pinnacle; only big ones reach the skyline.
 */
export function spike(c: Clay, [x, y, z]: V3, w: number, h: number, skin: Skin): void {
	if (!c.detail && w < 1) return;
	const shaft = y + h * 0.42;
	c.at(x, 0, z, 0, () => {
		// From afar one slim point, standing where the shaft stands.
		prism(c, rectangle(w * 1.05, w * 1.05), c.detail ? shaft : y, y + h, skin, { taper: 0 });
		if (!c.detail) return;
		box(c, [0, y, 0], [w, shaft - y, w], skin, 'up down');
		for (let i = 0; i < 4; i++)
			c.at(0, shaft, 0, (i * Math.PI) / 2, () =>
				c.flat(
					[
						[-w * 0.62, -w * 0.1, w * 0.6],
						[w * 0.62, -w * 0.1, w * 0.6],
						[0, w * 1.4, w * 0.42]
					],
					skin
				)
			);
		const s = w * 0.3;
		for (const t of [0.35, 0.68]) {
			const wide = w * 1.05 * (1 - t) + s;
			box(c, [0, shaft + (y + h - shaft) * t, 0], [wide, s * 0.8, wide], skin, 'none');
		}
		box(c, [0, y + h - s, 0], [s * 1.3, s * 1.1, s * 1.3], skin, 'none');
	});
}

/** How a stepped door is made: its outer arch, how many steps, and how far each goes back. */
export type Portal = { door: Opening; steps: number; back: number; lintel: number };

/** The hole a portal needs in its wall. */
export const mouth = ({ door }: Portal, c: Clay): V2[] => outline(door, c.detail);

/** Arch behind arch with slim shafts between, then two oak leaves under a carved field. */
export function portal(c: Clay, p: Portal, skin: Skin, field = skin): void {
	const { door, steps, back, lintel } = p;
	const arch = (k: number): Opening => ({ ...door, w: door.w - k * 0.62, h: door.h - k * 0.42 });
	const last = c.detail ? steps : 0;
	for (let k = 0; k < last; k++) {
		const q = outline(arch(k), c.detail);
		jamb(c, q, -k * back, -(k + 1) * back, skin, true);
		sheet(c, q, [outline(arch(k + 1), c.detail)], skin, -(k + 1) * back);
		for (const s of [-1, 1]) {
			const x = door.x + s * (arch(k).w / 2 - 0.15);
			const top = door.y + door.h - door.w * (door.head === 'point' ? 0.87 : 0.5);
			limb(c, [x, door.y, -k * back - 0.3], [x, top, -k * back - 0.3], 0.1, field, 1);
			box(c, [x, top, -k * back - 0.3], [0.34, 0.3, 0.34], field, 'none');
		}
	}
	const inner = outline(arch(last), c.detail);
	const z = c.detail ? -last * back : 0.02;
	if (c.detail) jamb(c, inner, z, z - 0.3, skin, true);
	sheet(c, inner, [], field, z - 0.28);
	const half = arch(last).w / 2;
	for (const s of [-1, 1]) {
		const [a, b] = s < 0 ? [door.x - half, door.x - 0.12] : [door.x + 0.12, door.x + half];
		box(c, [(a + b) / 2, door.y, z - 0.25], [b - a, lintel, 0.1], OAK, 'n down');
		if (!c.detail) continue;
		for (let i = 0; i < 4; i++)
			box(
				c,
				[(a + b) / 2, door.y + 0.25 + (i * lintel) / 4, z - 0.19],
				[(b - a) * 0.72, lintel / 4 - 0.22, 0.05],
				OAK,
				'n'
			);
	}
	box(c, [door.x, door.y, z - 0.18], [0.24, lintel, 0.2], skin, 'n down');
	box(c, [door.x, door.y + lintel, z - 0.18], [half * 2, 0.32, 0.24], skin, 'n');
}
