// A carriage from its numbers: skin, doors that slide, panes, seats, poles and lamps. Its frame is
// that of move/ride.ts: x to the left, y up from the rails, z ahead of its middle.
import type { BufferGeometry } from 'three';
import { made } from '../../render/queue';
import { Form, type P3, type Stuff } from '../form';
import { room } from './cabin';
import type { Make } from './makes';

const RUBBER: Stuff = { colour: [0.012, 0.012, 0.013], rough: 0.7 };
const IRON: Stuff = { colour: [0.035, 0.033, 0.031], rough: 0.75 };
const PANE: Stuff = { colour: [0.02, 0.02, 0.022], rough: 0.04 };
const SCREEN: Stuff = { colour: [0.01, 0.01, 0.01], rough: 0.15, glow: 4 };

/** Half the body's width at a height, on the skin. */
export function wideAt(profile: Make['profile'], y: number): number {
	for (let i = 1; i < profile.length; i++) {
		const [a, b] = [profile[i - 1]!, profile[i]!];
		if (y <= b[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1);
	}
	return 0;
}

/** Where the body ends at a height: straight in the middle of a train, slanted at a cab. */
function endAt(m: Make, y: number, aside = 1): number {
	if (!m.cab) return m.long / 2;
	const up = Math.max((y - 1.1) / 2.4, 0);
	return m.long / 2 - m.sweep * Math.abs(aside) ** 2.6 - m.lean * up ** 1.5;
}

export type Zone = { from: number; to: number; kind: 'wall' | 'window' };
/** The side between the doors, from back to front: panes with posts between them. */
export function zones(m: Make): Zone[] {
	const half = m.wide / 2;
	const doors = [...m.doors].sort((a, b) => a - b);
	const marks = [-m.long / 2, ...doors.flatMap((d) => [d - half, d + half]), m.long / 2 - m.cab];
	const out: Zone[] = [];
	for (let i = 0; i < marks.length; i += 2) {
		const [a, b] = [marks[i]!, marks[i + 1]!];
		const many = Math.max(1, Math.round((b - a) / 2.3));
		const [first, last] = [a + 0.24, b - 0.24];
		const wide = (last - first - (many - 1) * 0.12) / many;
		let at = a;
		for (let k = 0; k < many; k++) {
			const from = first + k * (wide + 0.12);
			out.push({ from: at, to: from, kind: 'wall' }, { from, to: from + wide, kind: 'window' });
			at = from + wide;
		}
		out.push({ from: at, to: b, kind: 'wall' });
	}
	if (m.cab) out.push({ from: m.long / 2 - m.cab, to: m.long / 2, kind: 'wall' });
	return out;
}

const heights = ({ profile, glass }: Make) =>
	[...new Set([...profile.map((p) => p[1]), ...glass])].sort((a, b) => a - b);

const stuffAt = (m: Make, y: number) => (y < m.glass[0] ? m.low : y < m.glass[1] ? m.band : m.high);

/** The left side's skin and panes, without the doors. */
function side(m: Make, body: Form, panes: Form): void {
	const ys = heights(m);
	const at = (y: number, z: number, deep = 0): P3 => [
		wideAt(m.profile, y) - deep,
		y,
		Math.min(z, endAt(m, y))
	];
	for (const { from, to, kind } of zones(m))
		for (let i = 1; i < ys.length; i++) {
			const [a, b] = [ys[i - 1]!, ys[i]!];
			const glazed = kind === 'window' && a >= m.glass[0] - 0.01 && b <= m.glass[1] + 0.01;
			if (!glazed) {
				body.of(stuffAt(m, (a + b) / 2)).quad(at(a, to), at(a, from), at(b, from), at(b, to));
				continue;
			}
			panes
				.of(PANE)
				.quad(at(a, to, 0.012), at(a, from, 0.012), at(b, from, 0.012), at(b, to, 0.012));
		}
	// A rubber line around every pane.
	const [low, high] = m.glass;
	for (const { from, to, kind } of zones(m)) {
		if (kind !== 'window') continue;
		body.of(RUBBER);
		const e = 0.03;
		const line = (y0: number, y1: number, z0: number, z1: number) =>
			body.quad(at(y0, z1, -0.002), at(y0, z0, -0.002), at(y1, z0, -0.002), at(y1, z1, -0.002));
		line(low - e, low + e, from - e, to + e);
		line(high - e, high + e, from - e, to + e);
		line(low, high, from - e, from + e);
		line(low, high, to - e, to + e);
	}
}

/** Two leaves with tall panes; the frame behind them shows once they are open. */
function doors(m: Make, body: Form, panes: Form): void {
	const [foot, head] = [m.floor - 0.06, m.glass[1] + 0.22];
	const ys = [foot, 1.2, 1.32, m.glass[0], 2.62, head].filter((y, i, l) => !i || y > l[i - 1]!);
	const at = (y: number, z: number, deep: number): P3 => [wideAt(m.profile, y) - deep, y, z];
	const over = heights(m).filter((y) => y > head);
	for (const middle of m.doors) {
		for (const leaf of [-1, 1]) {
			const [z0, z1] = [middle + (leaf * m.wide) / 2, middle].sort((p, q) => p - q) as [
				number,
				number
			];
			const pane: [number, number] = [z0 + 0.11, z1 - 0.11];
			for (let i = 1; i < ys.length; i++) {
				const [a, b] = [ys[i - 1]!, ys[i]!];
				const glazed = a >= 1.3 && b <= 2.63;
				const strip = (p: number, q: number, how: Form, stuff: Stuff, deep: number) =>
					how.of(stuff, leaf).quad(at(a, q, deep), at(a, p, deep), at(b, p, deep), at(b, q, deep));
				strip(z0, glazed ? pane[0] : z1, body, m.leaf, 0.012);
				strip(z0, glazed ? pane[0] : z1, body, m.inner, 0.05);
				if (!glazed) continue;
				strip(pane[1], z1, body, m.leaf, 0.012);
				strip(pane[1], z1, body, m.inner, 0.05);
				strip(...pane, panes, PANE, 0.016);
			}
			// The rubber where the leaves meet, and the button with its ring of light.
			const seam = middle + leaf * 0.012;
			body.of(RUBBER, leaf).quad(...seamOf(at, foot, head, middle, seam));
			body
				.of({ colour: [0.12, 0.75, 0.2], rough: 0.4, glow: 1 }, leaf)
				.quad(...seamOf(at, 1.42, 1.47, middle + leaf * 0.06, middle + leaf * 0.1));
		}
		const half = m.wide / 2;
		// Sill, and the skin over the door.
		body
			.of({ colour: [0.5, 0.5, 0.48], rough: 0.4, metal: 1 })
			.box(
				[1.2, m.floor - 0.07, middle - half],
				[wideAt(m.profile, m.floor) - 0.005, m.floor + 0.002, middle + half]
			);
		const edges = [head, ...over];
		for (let i = 1; i < edges.length; i++) {
			const [a, b] = [edges[i - 1]!, edges[i]!];
			body
				.of(m.high)
				.quad(
					at(a, middle + half, 0),
					at(a, middle - half, 0),
					at(b, middle - half, 0),
					at(b, middle + half, 0)
				);
		}
		for (const [a, b] of [
			[m.profile[0]![1], 0.62],
			[0.62, foot]
		] as const)
			body
				.of(m.low)
				.quad(
					at(a, middle + half, 0),
					at(a, middle - half, 0),
					at(b, middle - half, 0),
					at(b, middle + half, 0)
				);
		// The thickness of the wall on both sides of the opening.
		for (const s of [-1, 1]) {
			const z = middle + s * half;
			body
				.of(m.inner)
				.quad(at(foot, z, 0.1), at(foot, z, 0.013), at(head, z, 0.013), at(head, z, 0.1));
		}
	}
}

const seamOf = (
	at: (y: number, z: number, deep: number) => P3,
	low: number,
	high: number,
	a: number,
	b: number
): [P3, P3, P3, P3] => {
	const [p, q] = a < b ? [a, b] : [b, a];
	return [at(low, q, 0.006), at(low, p, 0.006), at(high, p, 0.006), at(high, q, 0.006)];
};

/** Roof, floor and the dark things under it. */
function hull(m: Make, body: Form): void {
	const back = -m.long / 2;
	const front = m.long / 2;
	body.of(IRON);
	for (const z of m.cab ? [-m.long / 2 + 3.4, m.long / 2 - 4] : [-6.2, 6.2]) {
		body.box([-1.1, 0.28, z - 1.5], [1.1, 0.62, z + 1.5]);
		for (const w of [z - 1.05, z + 1.05])
			for (const x of [-0.7535, 0.7535])
				body.bar(
					[
						[x - 0.065, 0.425, w],
						[x + 0.065, 0.425, w]
					],
					0.425,
					18
				);
	}
	body.box([-1.25, 0.34, -3.2], [1.25, 0.98, 2.8]);
	const low = m.profile[0]!;
	body.quad(
		[-low[0], low[1], back],
		[low[0], low[1], back],
		[low[0], low[1], front - 0.7],
		[-low[0], low[1], front - 0.7]
	);
	// The dark ring of the joint to the next car, open in the middle.
	const ring = (z: number) => {
		const [w, h] = [1.3, 3.35];
		const [iw, ih] = [0.82, 3.0];
		body.of(RUBBER);
		body.quad([iw, m.floor - 0.1, z], [w, m.floor - 0.4, z], [w, h, z], [iw, ih, z]);
		body.quad([-w, m.floor - 0.4, z], [-iw, m.floor - 0.1, z], [-iw, ih, z], [-w, h, z]);
		body.quad([iw, ih, z], [w, h, z], [-w, h, z], [-iw, ih, z]);
		body.of({ ...RUBBER, inside: 1 });
		const s = Math.sign(z) * 0.12;
		body.quad([iw, m.floor - 0.1, z], [iw, ih, z], [iw, ih, z + s], [iw, m.floor - 0.1, z + s]);
		body.quad([-iw, m.floor - 0.1, z], [-iw, ih, z], [-iw, ih, z + s], [-iw, m.floor - 0.1, z + s]);
		body.quad([-iw, ih, z], [iw, ih, z], [iw, ih, z + s], [-iw, ih, z + s]);
	};
	ring(back);
	if (!m.cab) ring(front);
}

/** The face of the cab: painted foot, dark mask with the windscreen, lamps and the line's name. */
function face(m: Make, body: Form): void {
	const ys = [...new Set([...heights(m), 1.12, 1.38, 1.7, 2.96, 3.02, 3.24])].sort((a, b) => a - b);
	const us = [-1, -0.92, -0.78, -0.56, -0.44, -0.22, 0, 0.22, 0.44, 0.56, 0.78, 0.92, 1];
	const at = (u: number, y: number, out = 0): P3 => [
		u * wideAt(m.profile, y),
		y,
		endAt(m, y, u) + out
	];
	const lit = (stuff: Stuff, u0: number, u1: number, y0: number, y1: number, uv = false) => {
		const [a, b] = [Math.min(u0, u1), Math.max(u0, u1)];
		body.of(stuff);
		const corners: [number, number][] = [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		];
		body.quad(
			at(b, y0, 0.012),
			at(a, y0, 0.012),
			at(a, y1, 0.012),
			at(b, y1, 0.012),
			uv ? corners : undefined
		);
	};
	for (let i = 1; i < ys.length; i++)
		for (let k = 1; k < us.length; k++) {
			const [a, b, u, v] = [ys[i - 1]!, ys[i]!, us[k - 1]!, us[k]!];
			const dark = a >= 1.69 && a < 3.3 && Math.max(Math.abs(u), Math.abs(v)) < 0.97;
			body.of(dark ? m.mask : a > 3.3 ? m.high : m.face);
			body.quad(at(v, a), at(u, a), at(u, b), at(v, b));
		}
	/** A round thing on the face: a lamp, or the dark dish it lies in. */
	const disc = (stuff: Stuff, u: number, y: number, r: number, out: number) => {
		const w = wideAt(m.profile, y);
		body.of(stuff);
		const rim = (i: number): P3 => {
			const t = (i / 12) * Math.PI * 2;
			return at(u + (Math.cos(t) * r) / w, y + Math.sin(t) * r, out);
		};
		for (let i = 0; i < 12; i++) body.tri(at(u, y, out), rim(i), rim(i + 1));
	};
	for (const s of [-1, 1]) {
		lit(m.mask, s * 0.52, s * 0.93, 1.13, 1.36);
		disc({ colour: [0.8, 0.8, 0.78], rough: 0.1, glow: 2 }, s * 0.6, 1.245, 0.07, 0.02);
		disc({ colour: [0.8, 0.8, 0.78], rough: 0.1, glow: 2 }, s * 0.725, 1.245, 0.07, 0.02);
		disc({ colour: [0.25, 0.02, 0.02], rough: 0.15, glow: 3 }, s * 0.85, 1.245, 0.065, 0.02);
		// A wiper at rest, and the bar a driver holds on to when he climbs up from the track.
		body.of(RUBBER).bar([at(s * 0.08, 1.76, 0.03), at(s * 0.5, 1.84, 0.035)], 0.012, 4);
		body
			.of(m.pole)
			.bar(
				[
					at(s * 0.7, 1.46, 0.0),
					at(s * 0.7, 1.46, 0.05),
					at(s * 0.88, 1.46, 0.05),
					at(s * 0.88, 1.46, 0.0)
				],
				0.012,
				4
			);
	}
	lit(SCREEN, -0.5, 0.5, 3.02, 3.23, true);
	body.of(IRON).box([-0.2, 0.62, m.long / 2 - 0.5], [0.2, 0.92, m.long / 2 + 0.28]);
	body.of(m.face).box([-1.2, 0.28, m.long / 2 - 0.75], [1.2, 0.5, m.long / 2 - 0.35]);
}

/** Signs with the line and where it goes, over a pane on each side. */
function signs(m: Make, body: Form): void {
	const middle = (m.doors[0]! + m.doors[1]!) / 2;
	const [y0, y1] = [m.glass[1] - 0.24, m.glass[1] - 0.02];
	const x = (y: number) => wideAt(m.profile, y) + 0.003;
	// Inside one pane, or a post would cut the name in two.
	const pane = zones(m)
		.filter((z) => z.kind === 'window')
		.sort(
			(p, q) => Math.abs(p.from + p.to - 2 * middle) - Math.abs(q.from + q.to - 2 * middle)
		)[0]!;
	const half = Math.min(0.72, (pane.to - pane.from) / 2 - 0.05);
	const [a, b] = [(pane.from + pane.to) / 2 - half, (pane.from + pane.to) / 2 + half];
	const uv: [number, number][] = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1]
	];
	body.of(SCREEN);
	// Read from outside: on the left side forwards is to the reader's left.
	body.quad([x(y0), y0, b], [x(y0), y0, a], [x(y1), y1, a], [x(y1), y1, b], uv);
	body.quad([-x(y0), y0, a], [-x(y0), y0, b], [-x(y1), y1, b], [-x(y1), y1, a], uv);
}

export type Carriage = { body: BufferGeometry; panes: BufferGeometry };

/** In pieces, for whoever comes by while a picture is running (engine/stream). */
export function* carriageInPieces(m: Make): Generator<void, Carriage> {
	const [body, glass] = [new Form(), new Form()];
	side(m, body, glass);
	yield;
	doors(m, body, glass);
	yield* body.mirroring();
	hull(m, body);
	yield;
	room(m, body);
	yield;
	signs(m, body);
	if (m.cab) face(m, body);
	yield* glass.mirroring();
	return { body: yield* body.building(), panes: yield* glass.building() };
}
export const buildCarriage = (m: Make): Carriage => made(carriageInPieces(m));
