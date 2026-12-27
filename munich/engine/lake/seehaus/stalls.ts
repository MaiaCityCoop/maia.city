// The self-service stalls among the trees: deep roofs, open counters with light inside, a row of
// fresh mugs, boards with what there is to eat. They share the skins of the house.
import type { Mould, V3 } from './mould';
import { gravelAt } from './floor';
import { roofOver } from './roof';
import { sideOf, type Way, WAYS } from './side';
import { type Block, type Hut, HUTS } from './site';

/** Metres the rail for the trays reaches out of a counter, and where one serves. */
export const RAILS = 0.7;
export const serves = (h: Hut, way: Way): boolean =>
	way === 'west' || way === 'south' || h.deep < 5;

type Clays = { metal: Mould; wall: Mould; white: Mould; pane: Mould };

function counter(c: Clays, b: Block, base: number, way: Way): void {
	const s = sideOf(b, way);
	const { long } = s;
	const [top, lintel] = [base + 1.02, base + 2.25];
	// Breast wall in boards, a steel top that reaches out for the trays, a rail to slide them on.
	c.wall.tint = [0.42, 0.3, 0.24];
	c.wall.quad(
		s.at(0, 0.02, base - 0.4),
		s.at(long, 0.02, base - 0.4),
		s.at(long, 0.02, top),
		s.at(0, 0.02, top)
	);
	c.white.tint = [0.62, 0.63, 0.63];
	c.white.box(s.at(long / 2, 0.12, top + 0.02), size(way, long - 0.1, 0.05, 0.62));
	for (const k of [0, 1, 2])
		c.white.box(s.at(long / 2, 0.5 + k * 0.09, top - 0.12), size(way, long - 0.3, 0.025, 0.025));
	c.wall.tint = [1, 1, 1];
	c.wall.quad(
		s.at(0, 0, lintel),
		s.at(long, 0, lintel),
		s.at(long, 0, base + b.eaves + 0.3),
		s.at(0, 0, base + b.eaves + 0.3)
	);
	backWall(c, s, top, lintel);
	c.white.tint = [0.5, 0.42, 0.34];
	c.white.box(s.at(long / 2, -1.12, top + 0.62), size(way, long - 0.4, 0.03, 0.3));
	c.white.tint = [0.75, 0.78, 0.78];
	for (let u = 0.5; u < long - 0.4; u += 0.135) {
		c.white.box(s.at(u, -1.08, top + 0.73), [0.1, 0.18, 0.1]);
		if (Math.sin(u * 7.3) > -0.2) c.white.box(s.at(u, -0.05, top + 0.13), [0.09, 0.17, 0.09]);
	}
	const posts = Math.max(Math.round(long / 2.4), 1);
	c.white.tint = [1, 1, 1];
	for (let i = 0; i <= posts; i++)
		c.white.box(s.at((long * i) / posts, 0.02, base + 1.3), [0.13, 2.7, 0.13]);
	menu(c, s, lintel, posts);
}

/** The far wall inside: tiles in the light of tubes under the lintel, and what stands before it. */
function backWall(c: Clays, s: ReturnType<typeof sideOf>, top: number, lintel: number): void {
	const parts = Math.max(Math.round(s.long / 0.6), 2);
	const wide = (s.long - 0.2) / parts;
	const rows = [top, top + 0.3, top + 0.66, top + 0.95, lintel];
	// The wall is brightest right under the tube, dark behind the shelf and down at the worktop.
	const light = [0.16, 0.36, 0.28, 1, 0.65];
	const lit = (u: number, row: number) =>
		light[row]! * (0.45 + 0.55 * Math.cos((u / 2.4) * Math.PI * 2) ** 2);
	c.pane.tint = [0.8, 1.12, 1.75];
	for (let i = 0; i < parts; i++)
		for (let r = 0; r < 4; r++) {
			const [u0, u1] = [0.1 + i * wide, 0.1 + (i + 1) * wide];
			c.pane.quad(
				s.at(u0, -1.3, rows[r]!),
				s.at(u1, -1.3, rows[r]!),
				s.at(u1, -1.3, rows[r + 1]!),
				s.at(u0, -1.3, rows[r + 1]!),
				[lit(u0, r), lit(u1, r), lit(u1, r + 1), lit(u0, r + 1)]
			);
		}
	c.pane.tint = [1, 1, 1];
	for (let u = 0.55, i = 0; u < s.long - 0.5; u += 0.62, i++) {
		const luck = Math.abs(Math.sin(i * 12.9 + s.long * 7.1));
		if (luck < 0.3) continue;
		// Crates, a cool box, a coffee machine: dark shapes against the light.
		const grey = 0.12 + 0.5 * luck * luck;
		c.white.tint = luck > 0.8 ? [0.5, 0.34, 0.12] : [grey, grey, grey * 1.02];
		c.white.box(
			s.at(u, -1.06, top + 0.12 + luck * 0.13),
			size(s.way, 0.5, 0.24 + luck * 0.26, 0.4)
		);
	}
	// Taps: a chromed column with three handles, one for every two metres and a half.
	for (let u = 1.2; u < s.long - 0.6; u += 2.5) {
		c.white.tint = [0.72, 0.73, 0.74];
		c.white.box(s.at(u, -0.2, top + 0.2), size(s.way, 0.09, 0.36, 0.09));
		c.white.box(s.at(u, -0.2, top + 0.4), size(s.way, 0.62, 0.08, 0.1));
		c.white.tint = [0.16, 0.13, 0.1];
		for (const k of [-0.24, 0, 0.24])
			c.white.box(s.at(u + k, -0.13, top + 0.52), size(s.way, 0.03, 0.17, 0.03));
	}
}

/** Dark boards over the counter, chalked with lines nobody can quite read from here. */
function menu(c: Clays, s: ReturnType<typeof sideOf>, lintel: number, posts: number): void {
	for (let i = 0; i < posts; i++) {
		const u = (s.long * (i + 0.5)) / posts;
		c.metal.tint = [0.1, 0.11, 0.1];
		c.metal.quad(
			s.at(u - 0.8, 0.05, lintel + 0.02),
			s.at(u + 0.8, 0.05, lintel + 0.02),
			s.at(u + 0.8, 0.05, lintel + 0.42),
			s.at(u - 0.8, 0.05, lintel + 0.42)
		);
		c.white.tint = [0.8, 0.79, 0.72];
		for (let k = 0; k < 4; k++) {
			const y = lintel + 0.36 - k * 0.085;
			const l = 0.55 + 0.35 * Math.abs(Math.sin(k * 2.1 + i));
			c.white.quad(
				s.at(u - 0.7, 0.056, y - 0.018),
				s.at(u - 0.7 + l, 0.056, y - 0.018),
				s.at(u - 0.7 + l, 0.056, y + 0.012),
				s.at(u - 0.7, 0.056, y + 0.012)
			);
			c.white.quad(
				s.at(u + 0.5, 0.056, y - 0.018),
				s.at(u + 0.7, 0.056, y - 0.018),
				s.at(u + 0.7, 0.056, y + 0.012),
				s.at(u + 0.5, 0.056, y + 0.012)
			);
		}
	}
}

const size = (way: Way, long: number, high: number, deep: number): V3 =>
	way === 'west' || way === 'east' ? [deep, high, long] : [long, high, deep];

export function stalls(c: Clays): void {
	for (const h of HUTS) {
		const box = {
			x0: h.x - h.wide / 2,
			z0: h.z - h.deep / 2,
			x1: h.x + h.wide / 2,
			z1: h.z + h.deep / 2
		};
		const base = gravelAt(h.x, h.z) + 0.04;
		const block: Block = {
			...box,
			name: h.name,
			eaves: 2.6,
			climb: h.deep * 0.3,
			top: [0.25, 0.1],
			base
		};
		roofOver(c.metal, block, {});
		for (const way of WAYS) {
			const s = sideOf(box, way);
			if (serves(h, way)) counter(c, block, base, way);
			else {
				c.wall.tint = [1, 1, 1];
				c.wall.quad(
					s.at(0, 0, base - 0.6),
					s.at(s.long, 0, base - 0.6),
					s.at(s.long, 0, base + 2.9),
					s.at(0, 0, base + 2.9)
				);
			}
		}
	}
}
