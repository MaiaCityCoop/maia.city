// The first king of Bavaria, Max I Joseph, sits in bronze before the opera since 1835. The map does
// not hold the monument, so it stands in the middle of its square by eye.
import type { Clay, V2 } from '../kit/clay';
import { figure, limb, lion, lump } from '../kit/ornament';
import { box, cap, cornice, lathe, ledge, moulding, prism, rectangle } from '../kit/shapes';
import { BRONZE, skin } from '../kit/skins';
import type { Model } from './model';

const GRANITE = skin('ashlar', 0x9d978d);

function king(c: Clay, y: number): void {
	box(c, [0, y, -0.55], [1.9, 1.5, 1.5], BRONZE);
	box(c, [0, y + 1.5, -1.15], [1.9, 1.9, 0.3], BRONZE);
	if (!c.detail) {
		box(c, [0, y + 1.2, -0.4], [1.3, 2.6, 1], BRONZE);
		return;
	}
	const robe: V2[] = [
		[0.62, 1.4],
		[0.66, 1.9],
		[0.52, 2.6],
		[0.6, 3.05],
		[0.22, 3.4],
		[0.18, 3.5]
	];
	c.at(0, y, -0.55, 0, () => lathe(c, robe, BRONZE, { sides: 10 }));
	lump(c, [0, y + 3.75, -0.5], [0.28, 0.36, 0.3], BRONZE, 10);
	for (const s of [1, -1]) {
		limb(c, [s * 0.32, y + 1.65, -0.4], [s * 0.42, y + 1.6, 0.65], 0.27, BRONZE, 0.85, 7);
		limb(c, [s * 0.42, y + 1.6, 0.6], [s * 0.45, y + 0.1, 0.75], 0.2, BRONZE, 0.7, 7);
	}
	// One hand on the sceptre, the other raised in greeting.
	limb(c, [-0.55, y + 2.95, -0.5], [-0.95, y + 2.1, 0.1], 0.16, BRONZE);
	limb(c, [-1, y + 1.4, 0.2], [-0.9, y + 3.6, 0], 0.05, BRONZE, 1);
	limb(c, [0.55, y + 2.95, -0.5], [1.15, y + 2.75, 0.1], 0.16, BRONZE);
	limb(c, [1.15, y + 2.75, 0.1], [1.3, y + 3.4, 0.5], 0.12, BRONZE);
}

export const maxJoseph: Model = {
	name: 'Max-Joseph-Denkmal',
	at: [195, -269],
	reach: 7,
	make(c, ground) {
		const y = ground(195, -269);
		c.flood = { ground: y, reach: 18, level: 0.6 };
		c.at(195, y, -269, 0.29, () => {
			for (const [i, s] of [9.4, 8.6, 7.8].entries())
				box(c, [0, -0.5, 0], [s, 0.68 + i * 0.18, s], GRANITE);
			prism(c, rectangle(5.4, 5.4), 0.4, 1.9, GRANITE, { top: GRANITE });
			const block = rectangle(3.3, 3.6);
			prism(c, block, 1.9, 5.4, BRONZE);
			moulding(c, block, 1.9, ledge(0.35, 0.5), BRONZE);
			moulding(c, block, 5, cornice(0.4, 0.6), BRONZE);
			for (const [x, z] of rectangle(4.6, 4.6))
				lion(c, [x, 1.9, z], 1.3, x > 0 ? 0 : Math.PI, BRONZE);
			if (c.detail)
				for (let k = 0; k < 4; k++)
					c.at(0, 0, 0, (k * Math.PI) / 2, () => {
						for (const x of [-1, -0.5, 0, 0.5, 1]) figure(c, [x, 2.6, 1.72], 1.9, BRONZE, x);
					});
			cap(c, rectangle(4.1, 4.4), 5.58, BRONZE);
			prism(c, rectangle(2.3, 2.7), 5.5, 6, BRONZE, { top: BRONZE });
			king(c, 6);
		});
	}
};
