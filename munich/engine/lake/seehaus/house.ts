// The Seehaus: four pavilions with swinging metal roofs, yellow walls behind white lattice, great
// arched windows to the lake, a hall with a row of small round dormers, and the low glazed ways in
// between. Its plan is the map's; the rest is read from photographs taken across the water.
import { type BufferGeometry, Group, Mesh, type MeshStandardMaterial } from 'three';
import { type Mould, Mould as Clay, type V3 } from './mould';
import { type Arch, OVER, roofAt, roofOver } from './roof';
import { type Side, sideOf, type Way, WAYS } from './side';
import { type Block, BLOCKS, FLOOR, LINKS } from './site';
import { stalls } from './stalls';
import { panes, built, sheets, painted } from './skins';

type Clays = { metal: Mould; wall: Mould; white: Mould; pane: Mould };

/** The great windows, wall by wall, as the photographs show them on the sides to the lake. */
const ARCHES: Record<string, Partial<Record<Way, Arch[]>>> = {
	'lake pavilion': {
		west: [
			{ u: 4.9, r: 1.62, spring: 2.3 },
			{ u: 9.4, r: 1.62, spring: 2.3 }
		],
		south: [
			{ u: 4.6, r: 1.55, spring: 2.3 },
			{ u: 9.4, r: 1.55, spring: 2.3 }
		]
	},
	'garden pavilion': {
		west: [
			{ u: 4, r: 1.5, spring: 2.05 },
			{ u: 8.6, r: 1.5, spring: 2.05 }
		],
		south: [
			{ u: 4.4, r: 1.5, spring: 2.05 },
			{ u: 9.4, r: 1.5, spring: 2.05 }
		]
	}
};

/** A flat bar between two points of a wall, `thick` out of it. */
function bar(m: Mould, s: Side, a: [number, number], b: [number, number], w: number, out: number) {
	const [du, dy] = [b[0] - a[0], b[1] - a[1]];
	const l = Math.hypot(du, dy) || 1;
	const [px, py] = [(-dy / l) * (w / 2), (du / l) * (w / 2)];
	const q = (p: [number, number], k: number, o: number) => s.at(p[0] + px * k, o, p[1] + py * k);
	m.quad(q(a, -1, out), q(b, -1, out), q(b, 1, out), q(a, 1, out));
	m.quad(q(a, 1, out), q(b, 1, out), q(b, 1, out - 0.06), q(a, 1, out - 0.06));
	m.quad(q(a, -1, out - 0.06), q(b, -1, out - 0.06), q(b, -1, out), q(a, -1, out));
}

function archWindow(c: Clays, s: Side, { u, r, spring }: Arch): void {
	const [y0, ys] = [FLOOR + 0.12, FLOOR + spring];
	const round = (radius: number, i: number, n: number): [number, number] => {
		const a = Math.PI * (1 - i / n);
		return [u + Math.cos(a) * radius, ys + Math.sin(a) * radius];
	};
	const { pane, white } = c;
	pane.quad(
		s.at(u - r, 0.02, y0),
		s.at(u + r, 0.02, y0),
		s.at(u + r, 0.02, ys),
		s.at(u - r, 0.02, ys)
	);
	const middle = s.at(u, 0.02, ys);
	for (let i = 0; i < 16; i++) {
		const [a, b] = [round(r, i, 16), round(r, i + 1, 16)];
		pane.tri(middle, s.at(b[0], 0.02, b[1]), s.at(a[0], 0.02, a[1]));
	}
	const [thick, thin] = [0.2, 0.085];
	for (let i = 0; i < 16; i++) {
		bar(white, s, round(r + 0.05, i, 16), round(r + 0.05, i + 1, 16), thick, 0.14);
		if (i < 10) bar(white, s, round(r * 0.52, i, 10), round(r * 0.52, i + 1, 10), thin, 0.1);
	}
	// Rays between the two arches, posts below them, and the cross bar they stand on.
	for (const i of [1, 2, 3, 4, 5]) bar(white, s, round(r * 0.52, i, 6), round(r, i, 6), thin, 0.1);
	bar(white, s, [u - r, ys], [u + r, ys], 0.16, 0.12);
	for (const k of [-1, 1]) {
		bar(white, s, [u + k * (r + 0.05), y0 - 0.1], [u + k * (r + 0.05), ys], thick, 0.14);
		bar(white, s, [u + k * r * 0.52, y0], [u + k * r * 0.52, ys], 0.13, 0.12);
		bar(white, s, [u + k * r * 0.76, y0], [u + k * r * 0.76, ys], 0.05, 0.08);
		bar(white, s, [u + k * r * 0.26, y0], [u + k * r * 0.26, ys], 0.05, 0.08);
	}
	bar(white, s, [u, y0], [u, ys], 0.1, 0.1);
	for (const y of [0.35, 0.68]) {
		const at = y0 + (ys - y0) * y;
		bar(white, s, [u - r, at], [u + r, at], 0.05, 0.08);
	}
}

/** Yellow plaster with white lattice for the roses, and a plain window where there is room. */
function fill(c: Clays, s: Side, from: number, to: number, eaves: number): void {
	const wide = to - from;
	if (wide < 0.5) return;
	const [low, high] = [FLOOR + 0.55, FLOOR + eaves - 0.5];
	const { white, pane } = c;
	const n = Math.max(Math.floor(wide / 3.4), 0);
	// Lattice for the roses, painted long ago in the colour of the wall's own light.
	const lattice = (a: [number, number], b: [number, number], out: number) => {
		white.tint = [0.93, 0.84, 0.62];
		const [w, up] = a[0] === b[0] ? [0.011, 0] : [0, 0.011];
		white.quad(
			...([s.at(a[0] - w, out, a[1] - up), s.at(b[0] + w, out, a[1] - up)] as const),
			...([s.at(b[0] + w, out, b[1] + up), s.at(a[0] - w, out, b[1] + up)] as const)
		);
		white.tint = [1, 1, 1];
	};
	let at = from;
	for (let i = 0; i <= n; i++) {
		const end = i < n ? from + ((i + 0.5) * wide) / n - 0.62 : to;
		for (let u = at + 0.14; u < end - 0.1; u += 0.27) lattice([u, low], [u, high], 0.05);
		for (let y = low; y < high; y += 0.27)
			if (end - at > 0.3) lattice([at + 0.1, y], [end - 0.1, y], 0.055);
		if (i === n) break;
		const [a, b] = [end, end + 1.24];
		pane.quad(s.at(a, 0.02, low), s.at(b, 0.02, low), s.at(b, 0.02, high), s.at(a, 0.02, high));
		for (const u of [a, (a + b) / 2, b]) bar(white, s, [u, low], [u, high], 0.1, 0.1);
		for (const y of [low, low + (high - low) * 0.68, high])
			bar(white, s, [a, y], [b, y], 0.09, 0.1);
		at = b;
	}
}

function walls(c: Clays, b: Block, open: readonly Way[]): void {
	for (const way of WAYS) {
		const s = sideOf(b, way);
		const { long } = s;
		const [foot, plinth, top] = [FLOOR - 1.4, FLOOR + 0.42, FLOOR + b.eaves + 0.3];
		c.wall.tint = [0.52, 0.55, 0.66];
		c.wall.quad(
			s.at(0, 0.06, foot),
			s.at(long, 0.06, foot),
			s.at(long, 0.06, plinth),
			s.at(0, 0.06, plinth)
		);
		c.wall.tint = [1, 1, 1];
		const arches = ARCHES[b.name]?.[way] ?? [];
		// Under the eaves the wall lies in its own shade at any hour.
		const [l, r] = [s.at(0, 0, top), s.at(long, 0, top)];
		c.wall.quad(s.at(0, 0, plinth), s.at(long, 0, plinth), r, l, [1, 1, 0.62, 0.62]);
		for (const arch of arches) {
			archWindow(c, s, arch);
			// Behind an eyebrow the wall climbs with the arch.
			for (let i = 0; i < 16; i++) {
				const p = (radius: number, k: number): V3 => {
					const angle = Math.PI * (1 - k / 16);
					const [across, up] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
					return s.at(arch.u + across, 0.01, FLOOR + arch.spring + up);
				};
				c.wall.quad(p(arch.r, i), p(arch.r, i + 1), p(arch.r + 0.34, i + 1), p(arch.r + 0.34, i));
			}
		}
		for (const u of [0.12, long - 0.12]) bar(c.white, s, [u, plinth], [u, top - 0.3], 0.26, 0.1);
		bar(c.white, s, [0, FLOOR + b.eaves - 0.22], [long, FLOOR + b.eaves - 0.22], 0.2, 0.09);
		if (!open.includes(way)) continue;
		const cuts = [0.3, ...arches.flatMap((a) => [a.u - a.r - 0.25, a.u + a.r + 0.25]), long - 0.3];
		for (let i = 0; i + 1 < cuts.length; i += 2) fill(c, s, cuts[i]!, cuts[i + 1]!, b.eaves);
	}
}

/** The row of small round windows in the hall's roof. */
function dormers(c: Clays, b: Block, way: Way, every: number): void {
	const s = sideOf(b, way);
	const [r, inward] = [0.6, 1.15];
	const base = FLOOR + roofAt(b, s, inward) - 0.1;
	const n = Math.floor((s.long - 5) / every);
	for (let i = 0; i <= n; i++) {
		const u = s.long / 2 + (i - n / 2) * every;
		const ring = (radius: number, k: number, out: number): V3 => {
			const a = Math.PI * (1 - k / 10);
			return s.at(u + Math.cos(a) * radius, out, base + 0.55 + Math.sin(a) * radius);
		};
		const middle = s.at(u, -inward + 0.04, base + 0.55);
		c.metal.tint = [0.72, 0.73, 0.73];
		for (let k = 0; k < 10; k++) {
			const [a, d] = [ring(r + 0.16, k, -inward + 0.22), ring(r + 0.16, k + 1, -inward + 0.22)];
			const [e, f] = [ring(r + 0.16, k, -inward - 2.6), ring(r + 0.16, k + 1, -inward - 2.6)];
			c.metal.quad(a, d, f, e);
			c.metal.quad(ring(r, k, -inward + 0.22), ring(r, k + 1, -inward + 0.22), d, a);
			c.pane.tri(middle, ring(r, k + 1, -inward + 0.04), ring(r, k, -inward + 0.04));
			const [p, q] = [Math.PI * (1 - k / 10), Math.PI * (1 - (k + 1) / 10)];
			const o = -inward + 0.12;
			const y = base + 0.55;
			const at = (t: number): [number, number] => [u + Math.cos(t) * r, y + Math.sin(t) * r];
			bar(c.white, s, at(p), at(q), 0.12, o);
		}
		const [y0, y1, o] = [base - 0.2, base + 0.55, -inward + 0.12];
		c.pane.quad(
			s.at(u - r, o - 0.08, y0),
			s.at(u + r, o - 0.08, y0),
			s.at(u + r, o - 0.08, y1),
			s.at(u - r, o - 0.08, y1)
		);
		for (const k of [-1, 0, 1])
			bar(c.white, s, [u + k * r, y0], [u + k * r, k ? y1 : y1 + r], 0.09, o);
		bar(c.white, s, [u - r, y1], [u + r, y1], 0.09, o);
		c.metal.box(s.at(u - r - 0.1, -inward - 0.9, (y0 + y1) / 2), [0.1, y1 - y0, 0.1]);
	}
}

function links(c: Clays): void {
	for (const box of LINKS) {
		const high = 3.1;
		for (const way of WAYS) {
			const s = sideOf(box, way);
			c.wall.tint = [1, 1, 1];
			c.wall.quad(
				s.at(0, 0, FLOOR - 1.4),
				s.at(s.long, 0, FLOOR - 1.4),
				s.at(s.long, 0, FLOOR + high),
				s.at(0, 0, FLOOR + high)
			);
			fill(c, s, 0, s.long, high);
		}
		const [x, z] = [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2];
		c.metal.tint = [0.7, 0.7, 0.7];
		c.metal.box([x, FLOOR + high + 0.1, z], [box.x1 - box.x0 + 0.7, 0.22, box.z1 - box.z0 + 0.7]);
	}
}

/** The white balustrade on the little terrace before the lake pavilion. */
function balustrade(white: Mould, b: Block): void {
	const s = sideOf(b, 'west');
	const [out, y] = [2.3, FLOOR - 0.1];
	for (let u = 0.6; u < s.long - 0.4; u += 0.17) {
		const post = Math.round((u - 0.6) / 0.17) % 14 === 0;
		white.box(s.at(u, out, y + 0.48), post ? [0.14, 1.1, 0.14] : [0.045, 0.86, 0.045]);
	}
	for (const h of [0.08, 0.94]) white.box(s.at(s.long / 2, out, y + h), [0.1, 0.07, s.long - 0.9]);
	white.tint = [0.72, 0.68, 0.6];
	white.box(s.at(s.long / 2, out / 2 + 0.1, y - 0.75), [out + 0.2, 1.5, s.long - 0.6]);
	white.tint = [1, 1, 1];
}

type Meshes = readonly (readonly [BufferGeometry, MeshStandardMaterial])[];

export class House {
	readonly object = new Group();
	private readonly skins: MeshStandardMaterial[];

	private constructor(all: Meshes) {
		this.skins = all.map(([, skin]) => skin);
		all.forEach(([shape, skin], i) => {
			const mesh = new Mesh(shape, skin);
			mesh.castShadow = i < 2;
			mesh.receiveShadow = true;
			mesh.matrixAutoUpdate = false;
			this.object.add(mesh);
		});
	}

	/** One block after the other. */
	static *built(): Generator<void, House> {
		const c: Clays = { metal: new Clay(), wall: new Clay(), white: new Clay(), pane: new Clay() };
		for (const b of BLOCKS) {
			roofOver(c.metal, b, ARCHES[b.name] ?? {});
			walls(c, b, WAYS);
			yield;
		}
		dormers(c, BLOCKS[1]!, 'west', 2.35);
		dormers(c, BLOCKS[1]!, 'east', 2.35);
		links(c);
		balustrade(c.white, BLOCKS[0]!);
		stalls(c);
		yield;
		return new House([
			[c.metal.geometry(), sheets()],
			[c.wall.geometry(), built('plaster', 0xe8d09a)],
			[c.white.geometry(), painted(0xe9e6dd, 0.55)],
			[c.pane.geometry(), panes()]
		]);
	}

	update(): void {}

	dispose(): void {
		for (const child of this.object.children) (child as Mesh).geometry.dispose();
		for (const skin of this.skins) skin.dispose();
	}
}
export { OVER };
