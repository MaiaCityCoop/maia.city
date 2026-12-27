// The walls of the Rondell at the Karlstor: arches on the ground, three storeys of white stucco
// between flat piers, a steep dark roof with dormers. Stands on written descriptions (Gabriel von
// Seidl 1899-1902, rebuilt more plainly after the war, arcades cut in then) and on the map's plan.
import type { Clay, V2, V3 } from '../kit/clay';
import { pilaster, railing, urn } from '../kit/classic';
import { column, figure } from '../kit/ornament';
import { box, cornice, gable, grow, ledge, moulding, prism } from '../kit/shapes';
import { PANES, skin } from '../kit/skins';
import { bentGable, hood, shield } from './kit-justiz';
import { archway, type Gate, storey } from './kit-storey';

const STUCCO = skin('plaster', 0xd9d3c4);
const REAR = skin('plaster', 0xcdc5b3);
const TRIM = skin('plain', 0xe0dac9);
const FOOT = skin('ashlar', 0xb3aa98);
export const SLATE = skin('tiles', 0x5b565e);
const IRON = skin('plain', 0x26282a);
const FRAME = skin('plain', 0x8a7a62);

export const HIGH = { bed: -2.4, belt: 5.3, eaves: 18, roof: 22.4 };
/** Sill and height of the three storeys over the arcade. */
const ROWS = [
	[6.5, 2.9],
	[10.6, 2.5],
	[14.2, 2]
] as const;

const axesOf = (w: number, each: number) => {
	const n = Math.max(Math.round(w / each), 1);
	return Array.from({ length: n }, (_, i) => ((i + 0.5) * w) / n);
};

/** The upper storeys of any stretch, and the beam under the roof. */
function upper(c: Clay, w: number, x: readonly number[], rich: boolean): void {
	const { belt, eaves } = HIGH;
	const wall = rich ? STUCCO : REAR;
	const cuts = [belt, 10, 13.7, eaves];
	ROWS.forEach(([y, h], k) => {
		const rim = rich ? 0.22 : 0.14;
		const row = { x, y, h, w: 1.45, frame: TRIM, rim, sill: k > 0, bare: true, deep: 0.3 };
		if (!c.detail && !k) storey(c, [0, belt, w, eaves], { ...row, x: [], bare: false }, wall);
		storey(c, [0, cuts[k]!, w, cuts[k + 1]!], row, wall);
	});
}

/** The beam under the roof and the line over the shops, once round a house or a court. */
export function lines(c: Clay, ring: readonly V2[]): void {
	const { belt, eaves } = HIGH;
	const flat = (out: number, high: number): V2[] => [
		[out, 0],
		[out, high]
	];
	moulding(c, ring, eaves - 0.9, c.detail ? cornice(0.65, 0.95) : flat(0.6, 0.95), TRIM);
	if (c.detail) moulding(c, ring, belt - 0.25, ledge(0.3, 0.5), TRIM);
}

/** A shop behind its arch: great panes in bronze over a plinth, and a pale board without a name. */
function shop(c: Clay, x: number, w: number, out: number): void {
	const rise = 4.4 - w / 2;
	box(c, [x, rise - 0.42, out], [w, 0.42, 0.14], TRIM, 'n e w');
	box(c, [x, 0, out], [w, 0.4, 0.16], FOOT, 'n e w down');
	for (const s of w > 3 ? [-0.25, 0, 0.25] : [-0.18, 0.18])
		box(c, [x + s * w, 0.4, out], [0.07, rise - 0.8, 0.1], FRAME, 'n up down');
	box(c, [x, rise, out], [0.07, w / 2 - 0.05, 0.1], FRAME, 'n up down');
}

/** A front on the round: an open arcade below, piers, hoods, and iron before the tall windows. */
export function fine(c: Clay, w: number, gate?: Gate): void {
	const { bed, belt, eaves } = HIGH;
	const x = axesOf(w, 3.6);
	const each = w / x.length;
	if (gate) archway(c, [0, w], [bed, belt], gate, FOOT);
	else {
		const arch = { x, y: 0, w: each - 1.05, h: 4.4, head: 'round', deep: 2, rim: 0.2 } as const;
		storey(c, [0, bed, w, belt], { ...arch, frame: FOOT, clear: true }, FOOT);
		if (c.detail) for (const at of x) shop(c, at, each - 1.05, -1.95);
	}
	upper(c, w, x, true);
	if (!c.detail) return;
	x.forEach((at, i) => {
		hood(c, at, ROWS[0][0] + ROWS[0][1] + 0.2, 2.1, i % 2 ? 'bent' : 'point', TRIM);
		hood(c, at, ROWS[1][0] + ROWS[1][1] + 0.12, 1.9, 'flat', TRIM);
		c.at(at - 0.95, 0, 0.42, 0, () => railing(c, 1.9, ROWS[0][0] - 0.1, 0.95, IRON));
		box(c, [at, ROWS[0][0] - 0.3, 0.22], [2.1, 0.2, 0.44], TRIM, 'n');
	});
	for (const at of [0, w]) {
		const s = at ? w - 0.3 : 0.3;
		box(c, [s, belt + 0.35, 0.08], [0.6, eaves - 1.25 - belt, 0.16], TRIM, 'n up down');
	}
}

/** A side or a back: shops or doors below, plain windows above. */
export function plain(c: Clay, w: number, gates: readonly Gate[] = []): void {
	const { bed, belt } = HIGH;
	const x = axesOf(w, 3.7);
	let from = 0;
	const piece = (to: number) => {
		const own = x.filter((a) => a > from + 1.3 && a < to - 1.3);
		const row = { x: own, y: 0.7, w: 2.2, h: 3.3, frame: TRIM, rim: 0.14, glass: PANES };
		if (to - from > 0.01) storey(c, [from, bed, to, belt], row, FOOT);
	};
	for (const g of gates) {
		const a = Math.max(g.x - g.w / 2 - 0.5, 0);
		piece(a);
		from = Math.min(g.x + g.w / 2 + 0.5, w);
		// Two millimetres over its neighbours, or light shines through the joint as a hairline.
		const ends = [a && a - 0.002, Math.min(from + 0.002, w)] as const;
		archway(c, ends, [bed, belt], g, FOOT);
	}
	piece(w);
	upper(c, w, x, false);
}

/** The broad end of the round: four axes, tall flat piers and a bent gable with a shield. */
export function pavilion(c: Clay, w: number): void {
	fine(c, w);
	const { belt, eaves } = HIGH;
	const y = eaves + 0.05;
	const [a, b] = [w / 2 - 4.6, w / 2 + 4.6];
	if (c.detail)
		for (let i = 0; i <= 4; i++) {
			const x = Math.min(Math.max((i * w) / 4, 0.55), w - 0.55);
			pilaster(c, x, belt + 0.35, 0.95, eaves - 1.25 - belt, 0.3, TRIM);
		}
	const o = { x: [w / 2], y: y + 0.9, w: 1.5, h: 2, head: 'round', frame: TRIM } as const;
	c.at(a, 0, 0, 0, () => storey(c, [0, y, b - a, y + 3.4], { ...o, x: [(b - a) / 2] }, STUCCO));
	bentGable(c, [a, b], y + 3.4, 2.1, TRIM, { out: 0.5, field: STUCCO, back: true });
	// Its sides, back to where the roof comes up.
	const sides: [V2, V2][] = [
		[
			[b, 0],
			[b, -2.6]
		],
		[
			[a, -2.6],
			[a, 0]
		]
	];
	for (const [from, to] of sides)
		c.along(from, to, 0, (d) =>
			c.flat(
				[
					[0, y, 0],
					[d, y, 0],
					[d, y + 3.4, 0],
					[0, y + 3.4, 0]
				],
				STUCCO
			)
		);
	if (c.detail) {
		shield(c, [w / 2, y + 3.5, 0.12], 1.5, TRIM);
		for (const x of [a, b, 0.7, w - 0.7]) urn(c, [x, y, 0.1], 1.5, TRIM);
	}
	c.at(0, 0, 0, Math.PI / 2, () =>
		gable(c, [-5.5, -b, -0.05, -a], y + 3.4, 2, SLATE, { over: 0.05 })
	);
}

/** The corner tower beside the gate, as high as its house: columns, statues, a low flat cap. All
 * four sides reach the ground, or one would look through between tower and house. */
export function tower(c: Clay, ring: readonly V2[]): void {
	const { bed, belt, eaves } = HIGH;
	const top = eaves + 0.7;
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => {
			const x = [w / 2];
			const arch = { x, y: 0, w: w - 2.8, h: 4.4, head: 'round', deep: 2, rim: 0.3 } as const;
			if (i < 2) {
				storey(c, [0, bed, w, belt], { ...arch, frame: FOOT, clear: true }, FOOT);
				if (c.detail) shop(c, w / 2, w - 2.8, -1.95);
				upper(c, w, x, true);
			}
			box(
				c,
				[w / 2, i > 1 ? bed : eaves, -0.1],
				[w, top - (i > 1 ? bed : eaves), 0.2],
				STUCCO,
				'n'
			);
			if (!c.detail || i > 1) return;
			for (const s of [0.85, w - 0.85]) {
				box(c, [s, belt + 0.2, 0.35], [1.1, 0.9, 1], TRIM, 'n');
				column(c, [s, belt + 1.1, 0.42], 0.34, 6.6, TRIM, 'leafed');
				box(c, [s, belt + 7.7, 0.35], [1, 0.5, 1], TRIM, 'n');
				figure(c, [s, belt + 8.2, 0.42], 2.2, TRIM);
			}
			hood(c, w / 2, 9.6, 2.2, 'bent', TRIM);
		})
	);
	const edge = c.detail ? cornice(0.6, 0.8) : ledge(0.6, 0.8).slice(1, 3);
	moulding(c, ring, eaves - 0.9, edge, TRIM);
	if (c.detail) moulding(c, ring, belt - 0.25, cornice(0.4, 0.6), TRIM);
	prism(c, grow(ring, -0.15), top - 0.1, top + 0.9, SLATE, { taper: 0.3, top: SLATE });
}

/** A dormer standing in the steep roof: a front, two cheeks and a bent lid. */
export function dormer(c: Clay, x: number): void {
	const y = HIGH.eaves + 0.9;
	const o = { x: [0], y: y + 0.35, w: 0.95, h: 1.5, frame: TRIM, rim: 0.12, deep: 0.15 };
	c.at(x, 0, -0.45, 0, () => {
		c.at(0, 0, 0, 0, () => storey(c, [-0.8, y, 0.8, y + 2.1], o, TRIM));
		if (!c.detail) return;
		const cheek = (s: 1 | -1): V3[] => [
			[s * 0.8, y, 0],
			[s * 0.8, y, -2.2],
			[s * 0.8, y + 2.1, -2.2],
			[s * 0.8, y + 2.1, 0]
		];
		c.flat(cheek(1), SLATE);
		c.flat(cheek(-1).reverse(), SLATE);
		box(c, [0, y + 2.1, -1], [1.9, 0.14, 2.3], SLATE, 'none');
	});
}
