// The house south of the university on Ludwigstrasse, once the office of the salt mines, 1838-1843
// by Gärtner as well: bare brick in round arches between the light wing and the next corner.
import type { Clay, V2 } from '../kit/clay';
import { cap, cornice, gable, ledge, moulding } from '../kit/shapes';
import { dim, PANES, skin } from '../kit/skins';
import { type Fill, pierced, rank, roundels } from './kit-ludwig';

const BRICK = skin('brick', 0xb98a60);
const STONE = skin('rustic', 0xbfb196);
const TRIM = skin('plain', 0xcabd9f);
const ROOF = skin('tiles', 0x5d5352);
const GLASS = { ...PANES, tint: [0.45, 0.28, 0.11] as const };
const [LOW, MID, TOP] = [6.6, 12.4, 18.6];

const line = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];

function face(c: Clay, w: number, dressed: boolean, street = false): void {
	const n = Math.max(Math.round(w / 4.2), 1);
	const rings = [
		{ wide: 0.26, proud: 0.1, skin: TRIM },
		{ wide: 0.3, proud: 0.04, skin: dim(BRICK, 0.8), arch: true }
	];
	const fill: Fill = {
		...{ glass: GLASS, whole: true, n: dressed ? 9 : 5, deep: 0.45 },
		...{ rings: dressed ? rings : [], flat: !c.detail && !street }
	};
	const row = (y: number, h: number) => rank(n, 0, w, { y, w: 1.7, h });
	const rows = [row(1.8, 3.4), row(LOW + 1.4, 3.4), row(MID + 1.1, 3.1)] as const;
	if (!c.detail) {
		// The lowest row is half hidden by whatever stands in the street.
		const foot = rows[0].map((o) => ({ ...o, fill: { flat: true } }));
		pierced(c, [0, -1.5, w, TOP], [...foot, ...rows[1], ...rows[2]], BRICK, fill);
	} else {
		pierced(c, [0, -1.5, w, LOW], rows[0], STONE, fill);
		pierced(c, [0, LOW, w, MID], rows[1], BRICK, fill);
		pierced(c, [0, MID, w, TOP], rows[2], BRICK, fill);
	}
	moulding(c, line(w), TOP - 0.9, cornice(0.8, 0.9), TRIM, false);
	if (!dressed) return;
	moulding(c, line(w), LOW - 0.25, ledge(0.3, 0.5), TRIM, false);
	moulding(c, line(w), MID - 0.2, ledge(0.22, 0.4), TRIM, false);
	roundels(c, [0, w], TOP - 1.7, 0.75, 0.2, 0.8, TRIM);
}

/** From x0 at the next corner to x1 at the university's wing. */
export function saltOffice(c: Clay, x0: number, x1: number): void {
	const deep = -19.4;
	c.along([x0, 0], [x1, 0], 0, (w) => face(c, w, true, true));
	c.along([x0, deep], [x0, 0], 0, (w) => face(c, w, true));
	c.along([x1, deep], [x0, deep], 0, (w) => face(c, w, false));
	gable(c, [x0, deep, x1 + 2, 0], TOP + 0.33, 4.6, ROOF, { hips: [9, 0], over: 0.7 });
	cap(
		c,
		[
			[x0, 0],
			[x1, 0],
			[x1, deep],
			[x0, deep]
		],
		TOP - 0.3,
		ROOF
	);
}
