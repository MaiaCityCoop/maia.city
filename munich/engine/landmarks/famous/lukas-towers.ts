// The dome of St. Lukas, 63.7 m to the tip of its cross, and the two towers on the river's side.
import type { Clay, V2, V3 } from '../kit/clay';
import { jamb, type Opening, outline, sheet } from '../kit/openings';
import { finial, limb } from '../kit/ornament';
import { box, cap, cornice, lathe, ledge, polygon, prism, rectangle } from '../kit/shapes';
import { DARK, dim, GOLD } from '../kit/skins';
import { circle, roundArches, trim } from './kit-churches';
import { frame } from './kit-gothic';
import { bandFar, churchWall, eyeFar, slitFar, soundFar } from './kit-yonder';
import { sheets } from './lukas-copper';
import { ASHLAR, BRICK, BROWN, GREEN, LIGHTS, RIM, STONE } from './lukas-parts';

const FLAT = Math.PI / 8;
const corner = (wide: number) => wide / 2 / Math.cos(FLAT);
const around = (c: Clay, ring: readonly V2[], make: (w: number, i: number) => void): void =>
	ring.forEach((a, i) => c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => make(w, i)));

/** A gable of brick with a stone rim, on a wall of the frame; `eye`: the radius of its round hole. */
export function gablet(c: Clay, w: number, y: number, rise: number, eye: number, back = 0): void {
	const mid = w / 2;
	if (!c.detail) {
		// A stone triangle with the brick one in it; the small ones are nearly all stone.
		const outer: V2[] = [
			[0, y],
			[w, y],
			[mid, y + rise]
		];
		const field: V2[] = [
			[w * 0.12, y],
			[w * 0.88, y],
			[mid, y + rise * 0.76]
		];
		sheet(
			c,
			w > 4 ? [outer[0]!, field[0]!, field[2]!, field[1]!, outer[1]!, outer[2]!] : outer,
			[],
			STONE
		);
		if (w > 4) sheet(c, field, [], BRICK);
		if (eye > 0.3) eyeFar(c, mid, y + rise * 0.34, eye, DARK);
		return;
	}
	const hole = eye ? [circle(mid, y + rise * 0.38, eye, 14)] : [];
	sheet(
		c,
		[
			[0, y],
			[w, y],
			[mid, y + rise]
		],
		hole,
		BRICK
	);
	for (const q of hole) {
		jamb(c, q, 0, -0.35, STONE);
		sheet(c, q, [], DARK, -0.3);
		// The dome's gables carry a wreath around their eye.
		if (eye > 0.7) wreath(c, [mid, y + rise * 0.38], eye * 0.72);
	}
	const l = Math.hypot(mid, rise);
	const [ux, uy] = [mid / l, rise / l];
	const t = Math.min(0.3, w * 0.045);
	for (const s of [-1, 1]) {
		const at = (a: number, b: number, z: number): V3 => [
			mid + s * (mid + 0.25 - ux * a + uy * b),
			y - 0.2 + uy * a + ux * b,
			z
		];
		const end = l + 0.35;
		const face = (...p: V3[]) => c.flat(s < 0 ? p : p.reverse(), STONE);
		face(at(0, -t, 0.3), at(end, -t, 0.3), at(end, t * 0.5, 0.3), at(0, t * 0.5, 0.3));
		// The stone lies on the wall; behind it the little roof is copper like the big ones.
		for (const [z0, z1, cover] of [
			[0.3, -0.25, STONE],
			[-0.25, -back, GREEN]
		] as const) {
			// It starts over the wall, or it would hang out past the next side of the tower.
			const foot = cover === GREEN ? (0.27 + uy * t * 0.5) / ux : 0;
			if (z1 >= z0) continue;
			c.flat(
				(s < 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]).map((k) =>
					at(k % 3 ? end : foot, t * 0.5, k < 2 ? z0 : z1)
				),
				cover
			);
		}
		face(at(0, -t, 0), at(end, -t, 0), at(end, -t, 0.3), at(0, -t, 0.3));
	}
}

/** A ring of yellow stone laid into a round hole, with a smaller hole in it. */
function wreath(c: Clay, [x, y]: V2, r: number): void {
	const eye = circle(x, y, r, 10);
	sheet(c, circle(x, y, r * 1.5, 12), [eye], STONE, 0.06);
	jamb(c, eye, 0.06, -0.3, STONE);
}

/** Twin lights under a round eye, and the narrow dark arches beside them. */
const TWIN = { ...LIGHTS, bars: undefined, deep: 0.8 };
const SLIT = { glass: DARK, deep: 0.5 };

/** Copper where the rain runs off it, along the ribs. */
const WORN = dim(GREEN, 0.7);

/** The drum of eight sides, each with a triple window and its own gable. */
function drum(c: Clay, foot: number, top: number): void {
	const ring = polygon(8, corner(15.4), FLAT);
	around(c, ring, (w) => {
		const sill = 34.8;
		const o: Opening = { x: w / 2, y: sill, w: 2.5, h: 4.2, head: 'round' };
		const narrow = [-1, 1].map(
			(k): Opening => ({ x: w / 2 + k * 2.05, y: sill, w: 0.9, h: 3.2, head: 'round' })
		);
		const all = c.detail ? [narrow[0]!, o, narrow[1]!] : [o];
		churchWall(
			c,
			[0, foot, w, top],
			all.map((q) => ({ ...q, fill: q === o ? TWIN : SLIT })),
			BRICK,
			{},
			RIM
		);
		if (!c.detail) for (const q of narrow) slitFar(c, q, DARK);
		for (const q of all) frame(c, q, 0.17, 0.14, STONE);
		for (const x of c.detail ? [-1.42, 1.42] : [])
			limb(c, [w / 2 + x, sill, 0.16], [w / 2 + x, sill + 2.9, 0.16], 0.12, STONE, 1);
		roundArches(c, [0.6, w - 0.6], top - 1.25, 0.55, 0.2, 0.86, STONE);
		roundArches(c, [0.4, w - 0.4], sill - 1.75, 0.5, 0.18, 0.93, STONE);
		c.at(0, 0, 0.1, 0, () => gablet(c, w, top, 3.2, 0.85, 3));
	});
	for (const [x, z] of c.detail ? ring : []) {
		prism(c, rectangle(0.8, 0.8, x * 0.99, z * 0.99), foot, top, BRICK);
		limb(c, [x * 1.03, 34.4, z * 1.03], [x * 1.03, top - 0.8, z * 1.03], 0.13, STONE, 1);
		limb(c, [x * 1.02, top - 0.2, z * 1.02], [x * 1.12, top - 0.1, z * 1.12], 0.12, STONE);
	}
	trim(c, ring, 33.6, ledge(0.4, 0.7), BROWN);
	trim(c, ring, top - 0.6, cornice(0.55, 0.8), STONE);
}

/** Every second ring of a turned body is enough for the skyline. */
const far = (c: Clay, all: V2[]): V2[] =>
	c.detail ? all : all.filter((_, i) => i % 2 === 0 || i === all.length - 1);

const HOOD: V2[] = [
	[corner(15.1), 40.4],
	[corner(14.8), 42.4],
	[corner(13.9), 44.5],
	[corner(12.3), 46.6],
	[corner(10), 48.6],
	[corner(7.3), 50.1],
	[corner(5), 50.9]
];

export function dome(c: Clay): void {
	drum(c, 29, 40.6);
	sheets(c, far(c, HOOD), GREEN);
	const rib = (i: number, off = 0) => FLAT + ((i + off) / 8) * Math.PI * 2;
	if (c.detail)
		for (let i = 0; i < 8; i++) {
			const at = ([r, y]: V2): V3 => [Math.cos(rib(i)) * r, y, Math.sin(rib(i)) * r];
			for (let k = 0; k + 1 < HOOD.length; k++)
				limb(c, at(HOOD[k]!), at(HOOD[k + 1]!), 0.19, WORN, 1);
			seams(c, rib(i), rib(i, 1));
		}
	lantern(c, 50.9, 2.3, 4.3, GREEN);
	const bulb: V2[] = [
		[2.1, 55.1],
		[2.15, 55.9],
		[1.75, 57.1],
		[0.9, 58.1],
		[0.45, 58.6],
		[0.6, 58.9],
		[0.3, 59.3],
		[0.1, 61.7]
	];
	lathe(c, far(c, bulb), GREEN, { sides: 8, faces: true, phase: FLAT });
	finial(c, [0, 61.6, 0], 0.27, 1.6, GOLD);
}

/** The standing seams of the sheet copper between two ribs. */
function seams(c: Clay, a: number, b: number): void {
	for (const t of [0.2, 0.4, 0.6, 0.8]) {
		const at = ([r, y]: V2): V3 => [
			r * (Math.cos(a) * (1 - t) + Math.cos(b) * t),
			y,
			r * (Math.sin(a) * (1 - t) + Math.sin(b) * t)
		];
		for (let k = 1; k + 2 < HOOD.length; k++)
			limb(c, at(HOOD[k]!), at(HOOD[k + 1]!), 0.05, dim(GREEN, 0.85), 1, 3);
	}
}

/** An open lantern of eight arches with gablets, behind a small railing. */
function lantern(c: Clay, y: number, r: number, h: number, metal: typeof GREEN): void {
	const ring = polygon(8, r, FLAT);
	if (!c.detail) {
		around(c, ring, (w) => {
			const o: Opening = { x: w / 2, y: y + 0.5, w: w * 0.6, h: h * 0.8, head: 'round' };
			churchWall(c, [0, y, w, y + h], r > 1 ? [o] : [], metal, { glass: DARK });
		});
		return;
	}
	const wide = polygon(8, r * 1.32, FLAT);
	trim(c, wide, y - 0.2, cornice(r * 0.12, 0.5), metal);
	cap(c, wide, y + 0.25, metal);
	around(c, ring, (w) => {
		const o: Opening = { x: w / 2, y: y + 0.5, w: w * 0.72, h: h * 0.78, head: 'round' };
		churchWall(c, [0, y, w, y + h], [o], metal, { through: true, deep: r * 0.12 });
		sheet(
			c,
			[
				[-0.05, y + h - 0.2],
				[w + 0.05, y + h - 0.2],
				[w / 2, y + h + w * 0.75]
			],
			[],
			metal,
			0.16
		);
	});
	cap(c, ring, y + h, metal);
	limb(c, [0, y, 0], [0, y + h, 0], r * 0.14, metal, 1);
	for (const [x, z] of ring) limb(c, [x, y, z], [x, y + h * 0.62, z], r * 0.09, metal, 1);
	for (const [x, z] of wide) {
		box(c, [x, y, z], [r * 0.12, h * 0.3, r * 0.12], metal, 'down');
		finial(c, [x, y + h * 0.3, z], r * 0.06, 0, metal);
	}
	around(c, wide, (w) => box(c, [w / 2, y + h * 0.24, 0], [w, 0.08, 0.08], metal, 'none'));
}

/** A river tower: a square with four gables, eight sides with sound arches, a dark hood. */
export function riverTower(c: Clay, x: number, z: number, turn: number): void {
	c.at(x, 0, z, turn, () => {
		const ring = rectangle(7.4, 7.4);
		around(c, ring, (w) => {
			const low: Opening = { x: w / 2, y: 5, w: 1.5, h: 4, head: 'round' };
			const o: Opening = { x: w / 2, y: 15.4, w: 3.6, h: 7.9, head: 'point' };
			const seen = c.detail ? [low, o] : [low];
			churchWall(c, [0, -4, w, 25.4], seen, BRICK, { ...TWIN, glass: DARK }, RIM);
			frame(c, o, 0.28, 0.18, STONE);
			frame(c, low, 0.2, 0.14, STONE);
			if (!c.detail) {
				soundFar(c, o, STONE, DARK);
				gablet(c, w, 25.4, 4, 0.55);
				bandFar(c, w, -4, 6, ASHLAR);
				return;
			}
			box(c, [w / 2, -4, 0.14], [w + 0.5, 6, 0.4], ASHLAR, 'n down');
			for (const u of [0.45, w - 0.45]) box(c, [u, -4, 0.12], [0.9, 28.8, 0.24], BRICK, 'n down');
			c.at(0, 0, 0.05, 0, () => gablet(c, w, 25.4, 4, 0.55, 3.4));
			stepped(c, w, 25.4, 4);
			trim(
				c,
				[
					[0, 0],
					[w, 0]
				],
				13,
				ledge(0.25, 0.5),
				STONE,
				false
			);
		});
		roofs(c);
		belfry(c);
	});
}

/** The frieze of small arches that climbs along the gable of a tower. */
function stepped(c: Clay, w: number, y: number, rise: number): void {
	if (!c.detail) return;
	const n = 4;
	for (let i = 0; i < n * 2; i++) {
		const x = ((i + 0.5) * w) / (n * 2);
		const t = 1 - Math.abs(x - w / 2) / (w / 2);
		box(c, [x, y + rise * t - 1.35, 0.14], [w / (n * 2.9), 0.6, 0.18], STONE, 'n');
	}
}

/** Four small copper roofs that run from the gables into the eight-sided storey. */
function roofs(c: Clay): void {
	for (let i = 0; i < 4; i++)
		c.at(0, 0, 0, (i * Math.PI) / 2, () => {
			const [h, y0, y1] = [3.66, 25.36, 29.38];
			c.flat(
				[
					[-h, y0, h],
					[0, y1, h],
					[0, y1, 0]
				]
					.map((p) => p as V3)
					.reverse(),
				GREEN
			);
			c.flat(
				[
					[h, y0, h],
					[0, y1, h],
					[0, y1, 0]
				] as V3[],
				GREEN
			);
		});
}

/** An arch with half the corners it would have up close; these stand thirty metres up. */
const coarse = (o: Opening): V2[] => outline(o, 1).filter((_, i) => i < 2 || i % 2 === 0);

/** One side of the sound storey: a wide arch, in it two lights and a big four-leaf hole on top. */
function sound(c: Clay, o: Opening, w: number, [y0, y1]: readonly [number, number]): void {
	const ring = coarse(o);
	const edge: V2[] = [
		[0, y0],
		[w, y0],
		[w, y1],
		[0, y1]
	];
	sheet(c, edge, [ring], BRICK);
	jamb(c, ring, 0, -0.3, BRICK);
	const [cx, cy, r] = [o.x, o.y + o.h - o.w * 0.48, o.w * 0.31];
	const leaf = Array.from({ length: 12 }, (_, i): V2 => {
		const a = ((i + 0.5) / 12) * Math.PI * 2;
		const q = r * (i % 3 === 1 ? 1 : 0.86);
		return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
	});
	const lights = [-1, 1].map((s) =>
		coarse({ x: o.x + s * o.w * 0.24, y: o.y + 0.02, w: o.w * 0.37, h: o.h * 0.56, head: 'round' })
	);
	const holes = [leaf, ...lights];
	sheet(c, ring, holes, STONE, -0.3);
	for (const hole of holes) jamb(c, hole, -0.3, -0.8, STONE);
	sheet(c, ring, [], DARK, -0.8);
	frame(c, o, 0.17, 0.14, STONE);
}

function belfry(c: Clay): void {
	const ring = polygon(8, corner(6.4), FLAT);
	const [foot, top] = [25, 35.9];
	around(c, ring, (w) => {
		const o: Opening = { x: w / 2, y: 30.3, w: 1.95, h: 4.4, head: 'round' };
		if (c.detail) sound(c, o, w, [foot, top]);
		else {
			churchWall(c, [0, foot, w, top], [], BRICK);
			soundFar(c, o, STONE, DARK);
			bandFar(c, w, 29.5, 0.8, BROWN);
		}
		roundArches(c, [0.2, w - 0.2], top - 0.9, 0.45, 0.16, 0.5, STONE);
		c.at(0, 0, 0.08, 0, () => gablet(c, w, top, 1.7, 0.22, 1));
	});
	for (const [x, z] of c.detail ? ring : []) {
		limb(c, [x, 30.2, z], [x, top - 0.6, z], 0.15, STONE, 1);
		limb(c, [x, top - 0.3, z], [x * 1.18, top - 0.2, z * 1.18], 0.09, STONE);
	}
	trim(c, ring, 29.4, ledge(0.35, 0.8), BROWN);
	trim(c, ring, top - 0.4, cornice(0.35, 0.6), STONE);
	const hood: V2[] = [
		[corner(6.5), top + 0.1],
		[corner(6.2), top + 1.4],
		[corner(5.4), top + 2.9],
		[corner(4.2), top + 4.3],
		[corner(2.7), top + 5.4],
		[corner(1.9), top + 5.9]
	];
	lathe(c, far(c, hood), BROWN, { sides: 8, faces: true, phase: FLAT });
	if (c.detail)
		for (let i = 0; i < 8; i++) {
			const a = FLAT + (i * Math.PI) / 4;
			const at = ([r, y]: V2): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
			for (let k = 0; k + 1 < hood.length; k++)
				limb(c, at(hood[k]!), at(hood[k + 1]!), 0.1, BROWN, 1, 4);
		}
	const y = top + 5.8;
	lantern(c, y, 0.85, 1.9, BROWN);
	lathe(
		c,
		far(c, [
			[1, y + 1.9],
			[0.95, y + 2.3],
			[0.5, y + 3],
			[0.12, y + 3.4]
		]),
		BROWN,
		{ sides: 8, faces: true, phase: FLAT }
	);
	if (c.detail) finial(c, [0, y + 3.3, 0], 0.16, 1, BROWN);
}
