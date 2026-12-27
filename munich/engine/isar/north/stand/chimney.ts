// The boiler chimney of the Muffatwerk, 1901: round yellow brick on an eight-sided foot, bound with
// iron hoops, fifty metres high. One sees it from every bridge.
import type { Clay, V2 } from '../../../landmarks/kit/clay';
import { box, lathe, moulding, polygon, prism } from '../../../landmarks/kit/shapes';
import { dim, skin } from '../../../landmarks/kit/skins';
import type { Model } from '../../../landmarks/models/model';
import { CHIMNEY } from './replaced';

const BRICK = skin('brick', 0xb98d5c);
const DARK = skin('brick', 0x7c5a3e);
const STONE = skin('ashlar', 0xb8ad97);
const IRON = skin('plain', 0x4a423b);
export const HIGH = 50;
const [FOOT, SHAFT] = [2.9, 9.2];

export const chimney: Model = {
	name: 'Chimney of the Muffatwerk',
	at: CHIMNEY as V2,
	reach: 4,
	make(c: Clay, ground) {
		const y = ground(...CHIMNEY);
		c.flood = { ground: y, reach: 20, level: 0.35 };
		c.at(CHIMNEY[0], y, CHIMNEY[1], 0.4, () => {
			const foot = polygon(8, FOOT, Math.PI / 8);
			prism(c, foot, -1.2, 1.1, STONE, { top: STONE });
			prism(c, polygon(8, FOOT - 0.16, Math.PI / 8), 1.1, SHAFT - 1, BRICK);
			const bands: V2[] = [
				[0, 0],
				[0.14, 0.12],
				[0.14, 0.4],
				[0.26, 0.5],
				[0.26, 0.85],
				[-0.5, 1.2]
			];
			moulding(c, polygon(8, FOOT - 0.16, Math.PI / 8), SHAFT - 1, bands, DARK);
			const at = (t: number) => 2.25 - 0.82 * t;
			const rows = 8;
			const line = Array.from({ length: rows + 1 }, (_, i): V2 => {
				const t = i / rows;
				return [at(t), SHAFT + (HIGH - 2.4 - SHAFT) * t];
			});
			lathe(c, line, BRICK, { sides: c.detail ? 28 : 12 });
			const top = HIGH - 2.4;
			const crown: V2[] = [
				[1.43, top],
				[1.62, top + 0.2],
				[1.62, top + 0.6],
				[1.86, top + 0.9],
				[1.86, top + 1.6],
				[1.6, top + 2.4],
				[1.15, top + 2.4],
				[1.1, top + 0.6]
			];
			lathe(c, crown, dim(DARK, 0.9), { sides: c.detail ? 28 : 12 });
			if (!c.detail) return;
			for (let i = 1; i < 14; i++) {
				const [t, r] = [i / 14, at(i / 14) + 0.025];
				const h = SHAFT + (top - SHAFT) * t;
				lathe(
					c,
					[
						[r, h],
						[r + 0.02, h + 0.01],
						[r + 0.02, h + 0.09],
						[r, h + 0.1]
					],
					IRON,
					{ sides: 28 }
				);
			}
			// The irons a sweep climbs on.
			for (let h = 3; h < HIGH - 2; h += 0.42) {
				const r = h < SHAFT ? FOOT - 0.3 : at((h - SHAFT) / (top - SHAFT));
				box(c, [0, h, r + 0.12], [0.42, 0.03, 0.24], IRON);
			}
		});
	}
};
