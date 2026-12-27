// Windows for fronts one stands close to: clear glass behind bars that are really there. Cheaper
// than openings.ts for hundreds of them, and the bars can be as fine as in an old casement.
import type { Clay, V2 } from '../kit/clay';
import { jamb, lamplit, type Opening, outline, sheet } from '../kit/openings';
import { box } from '../kit/shapes';
import { dim, PANES, skin, type Skin } from '../kit/skins';
import { clear } from './kit-fronts';

export type Sash = {
	frame: Skin;
	/** How far the glass lies behind the wall. */
	deep: number;
	/** Panes across and up; a bar between each two, the middle one thick where two wings meet. */
	across: number;
	up: number;
	/** Thickness of the thin bars. */
	bar?: number;
	/** Share of the height at which a thick crossbar divides the upper from the lower wings. */
	transom?: number;
	/** Share of the windows that show a blind or a curtain. */
	lived?: number;
};

/** Glass, jamb and bars of one opening. */
export function sash(c: Clay, o: Opening, wall: Skin, s: Sash): void {
	const ring = outline(o, c.detail);
	const back = c.detail ? -s.deep : 0;
	pane(c, o, ring, back);
	if (!c.detail) return;
	jamb(c, ring, 0, back, wall);
	drape(c, o, back + 0.012, s.lived);
	const { across, up, bar = 0.035, transom = 0, frame } = s;
	const straight = o.head === 'flat' ? o.h : o.h - o.w * (o.head === 'round' ? 0.5 : 0.225);
	/** How high the glass stands at `x` from the middle. */
	const high = (x: number) => {
		if (o.head === 'flat') return o.h;
		const t = Math.sqrt(Math.max(1 - (x / (o.w / 2)) ** 2, 0));
		return straight + (o.h - straight) * t;
	};
	const z = back + 0.03;
	const upright = (x: number, w: number) =>
		box(c, [o.x + x, o.y, z], [w, high(Math.abs(x) + w / 2), 0.07], frame, 'n up down');
	const cross = (y: number, h: number) => {
		const k = y > straight ? Math.sqrt(1 - ((y - straight) / (o.h - straight)) ** 2) : 1;
		// Nobody sees the upper and the lower edge of a bar as thin as a thumb.
		box(c, [o.x, o.y + y, z], [o.w * k, h, 0.07], frame, h < 0.04 ? 'n e w up down' : 'n e w');
	};
	for (const side of [-1, 1]) upright(side * (o.w / 2 - 0.04), 0.08);
	cross(0, 0.09);
	if (o.head === 'flat') cross(o.h - 0.08, 0.08);
	for (let i = 1; i < across; i++) upright((i / across - 0.5) * o.w, i * 2 === across ? 0.1 : bar);
	for (let k = 1; k < up; k++) cross((k * o.h) / up, bar);
	if (transom) cross(transom * o.h, 0.1);
}

/** A wall with holes of any kind, open at the foot where one walks through. */
export function pierced(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	holes: readonly Opening[],
	face: Skin,
	doors: readonly Opening[] = []
): void {
	const notches = [...doors]
		.sort((a, b) => a.x - b.x)
		.flatMap((o): V2[] => {
			const [left, right, ...over] = outline({ ...o, y: y0, h: o.h + o.y - y0 }, c.detail);
			return [left!, ...over.reverse(), right!];
		});
	const edge: V2[] = [[x0, y0], ...notches, [x1, y0], [x1, y1], [x0, y1]];
	sheet(
		c,
		edge,
		holes.map((o) => outline(o, c.detail)),
		face
	);
}

/** The sides and the ceiling of a passage, from the wall inwards. */
export function passage(c: Clay, o: Opening, foot: number, deep: number, face: Skin): void {
	jamb(c, outline({ ...o, y: foot, h: o.h + o.y - foot }, c.detail), 0, -deep, face, true);
}

/** Makes something that a lamp behind the glass lights up at night, 0 not at all to 1 fully. */
export function glowing(c: Clay, level: number, make: () => void): void {
	const usual = c.flood;
	if (level) c.flood = { ground: usual.ground, reach: 1e4, level };
	make();
	c.flood = usual;
}

/** How brightly the room behind an opening is lit at night, by the same dice as its glass. */
export function lampOf(c: Clay, o: Opening): number {
	const share = lamplit(c, PANES, o).tint[0] / PANES.tint[0];
	return share > 0.9 ? 0.8 : share > 0.3 ? 0.5 : 0;
}

const SKY = [0x35424d, 0x495863, 0x60717d].map((hex) => skin('plain', hex));

/**
 * The glass of an opening, `at` metres behind the wall. A dark room behind it makes it a mirror:
 * bright with sky at its head, dull with the street below. Where a lamp burns it stays clear.
 */
export function pane(c: Clay, o: Opening, ring: readonly V2[], at: number): void {
	const points = ring.map(([x, y]): [number, number, number] => [x, y, at]);
	if (!c.detail || lampOf(c, o)) {
		const glass = lamplit(c, PANES, o);
		c.flat(points, c.detail ? glass : dim(glass, 0.8), { uv: clear(ring) });
		return;
	}
	const mirror = SKY[Math.floor(chance(c, o.x, o.y, 5) * 3)]!;
	const shade = ring.map(([, y]) => 0.45 + (0.75 * (y - o.y)) / o.h);
	c.flat(points, mirror, { shade });
}

/** Cloth and paper seen through a pane: greyer than they are. */
const CLOTH = [0x9a958a, 0x8b8577, 0x7f8285, 0x93887a].map((hex) => skin('plain', hex));

/** A number from 0 to 1 that belongs to a place and never changes. */
export function chance(c: Clay, x: number, y: number, salt = 0): number {
	const [a, b, d] = c.place([x, y, salt]);
	return Math.abs(Math.sin(a * 91.7 + b * 47.3 + d * 13.1) * 43758.5) % 1;
}

/**
 * Somebody lives behind the glass: a blind let down some way, curtains at the sides, or a net over
 * the lower half. `z` is where the glass lies, `share` how many of the windows show anything.
 */
export function drape(c: Clay, o: Opening, z: number, share = 0.7): void {
	if (!c.detail) return;
	const k = chance(c, o.x, o.y);
	if (k > share) return;
	const cloth = CLOTH[Math.floor(chance(c, o.x, o.y, 1) * 4)]!;
	const high = o.head === 'flat' ? o.h : o.h - o.w * (o.head === 'low' ? 0.25 : 0.62);
	const by = 0.25 + 0.5 * chance(c, o.x, o.y, 2);
	const half = o.w / 2;
	const quad = (x0: number, y0: number, x1: number, y1: number) =>
		glowing(c, lampOf(c, o), () =>
			c.flat(
				[
					[o.x + x0, o.y + y0, z],
					[o.x + x1, o.y + y0, z],
					[o.x + x1, o.y + y1, z],
					[o.x + x0, o.y + y1, z]
				],
				cloth
			)
		);
	if (k < share * 0.45) quad(-half, high * (1 - by), half, high);
	else if (k < share * 0.8) {
		quad(-half, 0, -half + o.w * by * 0.4, high);
		quad(half - o.w * by * 0.45, 0, half, high);
	} else quad(-half, 0, half, high * by);
}
