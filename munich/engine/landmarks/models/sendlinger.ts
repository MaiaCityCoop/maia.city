// The Sendlinger Tor of 1318: two brick towers, and since 1906 one wide arch between them.
import type { V2 } from '../kit/clay';
import { flank, merlons, onMap, paving, type Way } from '../kit/fort';
import { type Opening, surround, wall } from '../kit/openings';
import { box, grow, ledge, moulding, outward, prism } from '../kit/shapes';
import { skin } from '../kit/skins';
import type { Model } from './model';

const PLASTER = skin('plaster', 0xcdbf9f);
const STONE = skin('ashlar', 0xaea38d);
const BRICK = skin('brick', 0x9a5f49);
const TILES = skin('tiles', 0x965f4a);

const SEND: [V2, V2] = [
	[-589.2, 370.7],
	[-582.5, 383.8]
];
export const sendlingerTor: Model = {
	name: 'Sendlinger Tor',
	at: [-580, 373],
	reach: 26,
	make(c, ground) {
		const y = ground(-586, 377);
		c.flood = { ground: y, reach: 20, level: 0.8 };
		c.along(...SEND, y, (w) => {
			const gate: Opening = { x: w / 2, y: 0, w: 9, h: 7.4, head: 'round' };
			const thick = 2.2;
			wall(
				c,
				[-1, -1.5, w + 1, 10],
				[{ ...gate, fill: { through: true, deep: thick / 2 } }],
				BRICK
			);
			surround(c, gate, 0.55, 0.12, STONE, false);
			merlons(
				c,
				[
					[-1, 0],
					[w + 1, 0]
				],
				10,
				BRICK,
				true
			);
			c.at(w, 0, -thick, Math.PI, () => {
				wall(
					c,
					[-1, -1.5, w + 1, 10],
					[{ ...gate, fill: { through: true, deep: thick / 2 } }],
					BRICK
				);
				merlons(
					c,
					[
						[-1, 0],
						[w + 1, 0]
					],
					10,
					BRICK,
					true
				);
			});
			box(c, [w / 2, 9.9, -thick / 2], [w + 2, 0.12, thick], STONE);
		});
		c.at(0, y, 0, 0, () => {
			for (const ring of SENDLINGER.towers) flank(c, outward(ring), 13, BRICK);
			for (const ring of SENDLINGER.walls) {
				const out = outward(ring);
				prism(c, out, -1.5, 8.2, BRICK, { top: STONE });
				moulding(c, out, 7.9, ledge(0.12, 0.3), STONE);
			}
			for (const ring of SENDLINGER.houses) {
				const out = outward(ring);
				prism(c, out, -1.5, 4.4, PLASTER);
				prism(c, grow(out, 0.3), 4.4, 6.4, TILES, { taper: 0.3, top: TILES });
			}
		});
		paving(c, ground, sendWays[0]!.from, sendWays[0]!.to, 9);
	}
};
export const sendWays: Way[] = [
	{ from: onMap(SEND, 7.35, 0.6), to: onMap(SEND, 7.35, -2.8), wide: 9 }
];
/** The parts beside the arch, as the map draws them. */
const SENDLINGER: Record<'towers' | 'walls' | 'houses', V2[][]> = {
	towers: [
		[
			[-596, 364.6],
			[-591.2, 365],
			[-588.8, 369.9],
			[-591.3, 373.8],
			[-596.3, 373.6],
			[-598.5, 369]
		],
		[
			[-586.3, 383.6],
			[-581.6, 383.9],
			[-579, 388.9],
			[-581.6, 392.6],
			[-586.7, 392.2],
			[-588.8, 387.8]
		]
	],
	walls: [
		[
			[-591.3, 365],
			[-590.9, 365.8],
			[-574.4, 357.2],
			[-575.5, 356.9],
			[-590, 364.4]
		],
		[
			[-575.5, 356.9],
			[-574.4, 357.2],
			[-578.3, 349.7],
			[-579.1, 350.1]
		],
		[
			[-580, 387.2],
			[-579.4, 388.3],
			[-564.5, 380.6],
			[-564, 378.9]
		],
		[
			[-564.5, 380.6],
			[-561.4, 386.7],
			[-560.3, 386.1],
			[-564, 378.9]
		]
	],
	houses: [
		[
			[-579.1, 350.1],
			[-575.5, 356.9],
			[-590, 364.4],
			[-593.6, 357.6]
		],
		[
			[-579.4, 388.3],
			[-564.5, 380.6],
			[-561.4, 386.7],
			[-576.3, 394.3]
		]
	]
};
