// The show front of the Justizpalast towards Karlsplatz: its middle swells out over three doors
// and three tall windows between half columns, with a storey more on top and needles at its corners.
import type { Clay, V2, V3 } from '../kit/clay';
import { column, figure } from '../kit/ornament';
import { box, cap, cornice, ledge, moulding } from '../kit/shapes';
import { OAK, skin } from '../kit/skins';
import { beam, entrance, front, LEVEL, ROWS, RUSTIC, STONE, TRIM } from './justiz-fronts';
import { obelisk, run, shield, trio } from './kit-justiz';
import { rail, storey } from './kit-storey';

const LEADS = skin('plain', 0x5b6264);
/** The bow in plan, metres along the front and out of it: where it begins, ends and how far. */
const [FROM, TO, OUT] = [5, 21, 4.1];
const BAYS = 3;
const TOP = 27.4;

/** Corners of the bow from left to right, the wall moved out by `by`. */
const bow = (by = 0, n = BAYS): V2[] => {
	const half = (TO - FROM) / 2;
	const r = (half * half + OUT * OUT) / (2 * OUT);
	const open = Math.asin(half / r);
	return Array.from({ length: n + 1 }, (_, i): V2 => {
		const a = -open + (2 * open * i) / n;
		return [(FROM + TO) / 2 + Math.sin(a) * (r + by), Math.cos(a) * (r + by) - (r - OUT) + 1.2];
	});
};

/** One side of the bow: a door, a window two storeys high, and a small one over it. */
function bay(c: Clay, w: number): void {
	const { bed, belt, order, beam: y, eaves } = LEVEL;
	const mid = [w / 2];
	const door = { x: mid, y: 0.65, w: 2.9, h: 4.9, head: 'round', deep: 1, rim: 0.35 } as const;
	storey(c, [0, bed, w, belt], { ...door, glass: OAK, frame: RUSTIC }, RUSTIC);
	const tall = { x: mid, y: 9, w: 3, h: 7.4, head: 'round', deep: 0.7, rim: 0.36 } as const;
	storey(c, [0, belt, w, 17], { ...tall, frame: TRIM }, STONE);
	const [sill, h] = ROWS[3];
	storey(c, [0, 17, w, c.detail ? y : eaves], { x: mid, y: sill, w: 2, h, frame: TRIM }, STONE);
	run(c, [0, w], belt, c.detail ? cornice(0.6, order - belt) : ledge(0.6, order - belt), TRIM);
	beam(c, w, 0.7);
	c.at(0, 0, 0.6, 0, () => rail(c, w, eaves, LEVEL.rail - eaves, TRIM));
	if (!c.detail) return;
	box(c, [w / 2, belt - 1.3, 0.25], [0.7, 1.2, 0.5], TRIM, 'n');
	shield(c, [w / 2, 15.9, 0.35], 1.5, TRIM);
	entrance(c, w / 2, 2.7, 0.33, 0.65);
}

function swell(c: Clay): void {
	const ring = bow();
	for (let i = 0; i < BAYS; i++) c.along(ring[i]!, ring[i + 1]!, 0, (w) => bay(c, w));
	const { bed, belt, order, beam: y, eaves } = LEVEL;
	for (const [x, z] of bow(0.55)) {
		const at = Math.atan2(x - (FROM + TO) / 2, 14);
		c.at(x, 0, z, -at, () => {
			if (!c.detail) {
				box(c, [0, bed, 0], [1.3, y - bed, 1.3], TRIM, 'n up down');
				return;
			}
			box(c, [0, bed, -0.1], [1.7, belt - bed, 1.4], RUSTIC, 'up down');
			box(c, [0, belt, -0.05], [1.9, order - belt + 1, 1.7], TRIM, 'down');
			column(c, [0, order + 1, 0], 0.62, y - order - 1, TRIM, 'leafed');
			box(c, [0, eaves, 0.1], [1, LEVEL.rail - eaves + 0.15, 0.9], TRIM, 'down');
			figure(c, [0, LEVEL.rail + 0.1, 0.1], 3.1, TRIM);
		});
	}
	cap(
		c,
		[[FROM, 0], ...bow(), [TO, 0]].map(([x, z]): V2 => [x!, z!]),
		eaves,
		LEADS
	);
}

/** The storey over the beam, its low dark roof, the arms and the group before it. */
function crown(c: Clay, w: number): void {
	const { eaves } = LEVEL;
	const back = -15;
	const line: V2[] = [
		[0.3, 0.4],
		[FROM, 0.4],
		...bow(-1.4, 6).slice(1, -1),
		[TO, 0.4],
		[w - 0.3, 0.4]
	];
	for (let i = 0; i + 1 < line.length; i++)
		c.along(line[i]!, line[i + 1]!, 0, (l) =>
			storey(c, [0, eaves, l, TOP], { x: [l / 2], y: 24.5, w: 1.3, h: 1.7, frame: TRIM }, STONE)
		);
	const ring: V2[] = [...line, [w - 0.3, back], [0.3, back]];
	for (const i of [ring.length - 3, ring.length - 2, ring.length - 1])
		c.along(ring[i]!, ring[(i + 1) % ring.length]!, 0, (l) =>
			storey(c, [0, eaves - 3, l, TOP], { x: [], y: 24, w: 1, h: 1 }, STONE)
		);
	moulding(
		c,
		ring,
		TOP - 0.6,
		c.detail
			? cornice(0.6, 0.8)
			: [
					[0, 0],
					[0.5, 0.3],
					[0.5, 0.8]
				],
		TRIM
	);
	const mid: V2 = [w / 2, -5];
	const steps: V2[] = c.detail
		? [
				[1, 0.2],
				[0.9, 1.3],
				[0.74, 2.3],
				[0.5, 3]
			]
		: [
				[1, 0.2],
				[0.55, 2.8]
			];
	const lift = ([q]: V2) =>
		ring.map(([x, z]): V2 => [mid[0] + (x - mid[0]) * q!, mid[1] + (z - mid[1]) * q!]);
	for (let k = 0; k + 1 < steps.length; k++) {
		const [low, high] = [lift(steps[k]!), lift(steps[k + 1]!)];
		const [y0, y1] = [TOP + steps[k]![1], TOP + steps[k + 1]![1]];
		low.forEach((a, i) => {
			const j = (i + 1) % low.length;
			const points: [V2, number][] = [
				[a, y0],
				[low[j]!, y0],
				[high[j]!, y1],
				[high[i]!, y1]
			];
			c.flat(
				points.map(([[x, z], y]): V3 => [x, y, z]),
				LEADS
			);
		});
	}
	cap(c, lift(steps.at(-1)!), TOP + steps.at(-1)![1], LEADS);
	for (const [x, z] of [
		[1.2, -0.6],
		[w - 1.2, -0.6],
		[1.2, back + 1],
		[w - 1.2, back + 1]
	] as V2[])
		obelisk(c, [x, TOP + 0.1, z], 1, 6.4, TRIM);
	trio(c, [w / 2, TOP + 0.1, 2.3], 4.4, TRIM);
}

export function showFront(c: Clay, w: number): void {
	for (const [a, b, outer] of [
		[0, FROM, 0.8],
		[TO, w, w - TO - 0.8]
	] as const)
		c.at(a, 0, 1.2, 0, () =>
			front(c, b - a, {
				axes: [(b - a) / 2 + (a ? -0.5 : 0.5)],
				wide: 1.5,
				hoods: ['point'],
				proud: 1.2,
				posts: [{ x: outer, kind: 'pilaster' }]
			})
		);
	swell(c);
	crown(c, w);
}
