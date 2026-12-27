// Six hundred tables with two benches each: lacquered boards on crossed red-brown legs, benches of
// worn yellow wood on green steel. In the boxes under the balcony a cloth lies on every table.
import { Color } from 'three';
import { BENCH, type Hall, luck, TABLE } from '../plan';
import { Loam, type V3 } from './clay';
import { at, type Stock } from './stock';

const [ORANGE, YELLOW, RUST, GREEN] = [0xbd7a40, 0xb18c50, 0x7a2f1c, 0x1f4a2e];
type Fine = 0 | 1 | 2;

/** Crossed legs of a folding table, standing across it at `x`. */
function crossed(c: Loam, x: number, out: number, top: number, thin: number): void {
	for (const s of [-1, 1]) {
		const foot: V3 = [x - Math.sign(x) * 0.02, 0.012, s * out];
		const head: V3 = [x, top, -s * out * 0.86];
		if (thin > 0.02) c.beam(foot, head, 0.03, 0.03);
		else c.tube([foot, head], 0.0135, 6);
	}
}
/** Legs of a bench: two uprights, a bar below, a slanting brace. */
function trestle(c: Loam, x: number, z: number, fine: boolean): void {
	const top = BENCH.high - BENCH.thick;
	for (const s of [-1, 1]) c.box([x, top / 2, z + s * 0.09], [0.028, top, 0.022]);
	if (!fine) return;
	c.box([x, 0.012, z], [0.03, 0.024, 0.24]).box([x, top - 0.012, z], [0.03, 0.02, 0.22]);
	c.beam([x, 0.2, z], [x - Math.sign(x) * 0.27, top - 0.01, z], 0.022, 0.012);
}

/** Paper on a table: the menu, a mat or two. Which lie there changes with `n`. */
function papers(c: Loam, n: number, y: number): void {
	const sheet = (x: number, z: number, turn: number) => {
		const [w, d] = [0.105, 0.148];
		const q = (u: number, v: number): V3 => [
			x + Math.cos(turn) * u * w - Math.sin(turn) * v * d,
			y + 0.0015,
			z + Math.sin(turn) * u * w + Math.cos(turn) * v * d
		];
		c.of(0xf0e8d2, 'paper').pane(q(-1, 1), q(1, 1), q(1, -1), q(-1, -1), [0, 0], [0.21, 0.297]);
	};
	const mat = (x: number, z: number) =>
		c.of(0xd8cfb8).turned(
			[x, y, z],
			[
				[0.047, 0],
				[0.047, 0.0018],
				[0.001, 0.0018]
			],
			14
		);
	if (n === 0) {
		sheet(-0.62, 0.12, 0.5);
		sheet(0.5, -0.1, 2.9);
	} else if (n === 1) sheet(0.12, 0.06, 1.7);
	mat(-0.86 + n * 0.3, -0.2);
	mat(0.72 - n * 0.4, 0.22);
	mat(0.9 - n * 0.2, -0.16);
}

function set(fine: Fine, n: number, cloth: boolean, hue: number): Loam {
	const c = new Loam();
	const { long, wide, high, thick } = TABLE;
	const lay = (y: number, z: number, w: number, thin: number, round: number) => {
		if (fine === 2) c.slab([0, y - thin / 2, z], long, thin, w, round, 0.005);
		else c.pane(...lid(long, y, z, w), [0, -long / 2], [w, long]);
	};
	c.of(ORANGE, 'table');
	lay(high, 0, wide, thick, 0.03);
	if (fine < 2) c.box([0, high - thick / 2, 0], [long, thick, wide - 0.002]);
	c.of(YELLOW, 'bench');
	for (const s of [-1, 1]) {
		lay(BENCH.high, s * BENCH.out, BENCH.wide, BENCH.thick, 0.02);
		if (fine < 2)
			c.box(
				[0, BENCH.high - BENCH.thick / 2 - 0.001, s * BENCH.out],
				[long, BENCH.thick, BENCH.wide]
			);
	}
	if (cloth) spread(c, fine, hue);
	if (fine) papers(c, n, high + (cloth ? 0.004 : 0));
	if (!fine) return c;
	c.of(RUST);
	for (const x of [-0.78, 0.78]) crossed(c, x, 0.27, high - thick, fine === 2 ? 0.01 : 0.03);
	if (fine === 2) {
		c.tube(
			[
				[-0.78, 0.38, 0],
				[0.78, 0.38, 0]
			],
			0.008,
			5
		);
		for (const x of [-0.78, 0.78])
			c.tube(
				[
					[x, 0.38, 0],
					[x - Math.sign(x) * 0.4, high - thick, 0]
				],
				0.007,
				5
			);
	}
	c.of(GREEN, 'paint');
	for (const x of [-0.82, 0.82]) for (const s of [-1, 1]) trestle(c, x, s * BENCH.out, fine === 2);
	return c;
}
/** The top face of a board whose grain runs along x. */
function lid(long: number, y: number, z: number, w: number): [V3, V3, V3, V3] {
	const l = long / 2;
	return [
		[-l, y, z - w / 2],
		[-l, y, z + w / 2],
		[l, y, z + w / 2],
		[l, y, z - w / 2]
	];
}

/** A cloth with lozenges, over the edges by a hand and a half, in soft folds at the corners. */
function spread(c: Loam, fine: Fine, hue: number): void {
	const { long, wide, high } = TABLE;
	const [l, w, y] = [long / 2 + 0.012, wide / 2 + 0.012, high + 0.0035];
	c.of(hue, 'lozenge');
	c.pane([-l, y, w], [l, y, w], [l, y, -w], [-l, y, -w], [0, 0], [2 * l, 2 * w]);
	const n = fine === 2 ? 14 : fine ? 4 : 1;
	const drop = (a: V3, b: V3, out: V3) => {
		for (let i = 0; i < n; i++) {
			const p = (t: number, low: number): V3 => {
				const wave = low * (0.012 + 0.014 * Math.sin(t * 23 + a[0] * 5));
				return [
					a[0] + (b[0] - a[0]) * t + out[0] * wave,
					y - low * 0.23,
					a[2] + (b[2] - a[2]) * t + out[2] * wave
				];
			};
			const [s, t] = [i / n, (i + 1) / n];
			const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
			c.pane(p(s, 1), p(t, 1), p(t, 0), p(s, 0), [s * span, 0], [span / n, 0.23]);
		}
	};
	drop([-l, y, w], [l, y, w], [0, 0, 1]);
	drop([l, y, -w], [-l, y, -w], [0, 0, -1]);
	drop([l, y, w], [l, y, -w], [1, 0, 0]);
	drop([-l, y, -w], [-l, y, w], [-1, 0, 0]);
}

/** Low walls of boards behind the last benches, and those between the boxes. */
function walls(h: Hall, stock: Stock): void {
	const c = new Loam();
	const { look } = h;
	for (const s of h.solids) {
		if (s.what !== 'fence' && s.what !== 'box') continue;
		const [w, d, high] = [s.x1 - s.x0, s.z1 - s.z0, s.y1 - s.y0];
		const mid: V3 = [(s.x0 + s.x1) / 2, s.y0 + high / 2, (s.z0 + s.z1) / 2];
		c.of(look.wood, 'boards').box(mid, [w * 0.7, high, d * 0.99]);
		c.of(look.paint).box(
			[mid[0], s.y1, mid[2]],
			[w + (w < d ? 0.05 : 0), 0.05, d + (w < d ? 0 : 0.05)]
		);
		if (high < 1.2) c.box([mid[0], s.y0 + 0.08, mid[2]], [w + 0.01, 0.12, d]);
	}
	stock.set(c);
}

export function* furniture(h: Hall, stock: Stock): Generator<void> {
	const kinds = [false, true].map((cloth) =>
		[0, 1, 2].map((n) =>
			stock.kind(
				{ shape: set(2, n, cloth, h.look.paint), until: 7.5 },
				{ shape: set(1, n, cloth, h.look.paint), until: 26 },
				{ shape: set(0, n, cloth, h.look.paint), until: 1e6 }
			)
		)
	);
	yield;
	for (const t of h.tables) {
		const own = kinds[t.zone === 'box' ? 1 : 0]![Math.floor(luck(t.n, h.n, 3) * 3)]!;
		// Every fifth set is an old one, darker and redder.
		const [old, v] = [luck(t.n, 5, h.n) < 0.2 ? 0.72 : 1, 0.88 + 0.24 * luck(t.n, 6, h.n)];
		const tint = new Color(v * (0.6 + 0.4 * old), v * old, v * old * (0.9 + 0.2 * luck(t.n, 9)));
		stock.put(own, at(t.x, t.y, t.z, t.along ? Math.PI / 2 : 0), tint);
	}
	walls(h, stock);
}
