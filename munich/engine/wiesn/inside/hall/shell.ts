// What closes a hall in: the floor of boards, painted walls with windows at the sides, the wall
// behind the porches with its three doors, the gable at the far end with a round window.
import { ShapeUtils, Vector2 } from 'three';
import { door } from '../../tents/front';
import { hullAt, hullCut } from '../hull';
import { FLOOR, GALLERY, type Hall, PORCH, type Pt } from '../plan';
import { Loam, type Stuff, type V2, type V3 } from './clay';
import { bulb } from './hanging';

/** A flat board of any outline at `z`, `way` 1 looking to the doors, -1 away; holes are cut out. */
export function plate(
	c: Loam,
	outline: readonly V2[],
	z: number,
	holes: readonly (readonly V2[])[] = []
): Loam {
	const flat = (ring: readonly V2[]) => ring.map(([x, y]) => new Vector2(x, y));
	const [ring, cut] = [flat(outline), holes.map(flat)];
	if (ShapeUtils.isClockWise(ring)) ring.reverse();
	for (const hole of cut) if (!ShapeUtils.isClockWise(hole)) hole.reverse();
	const first = c.corners;
	for (const { x, y } of [ring, ...cut].flat()) c.corner([x, y, z], [0, 0, 1], [x, y]);
	for (const t of ShapeUtils.triangulateShape(ring, cut)) c.index.push(...t.map((i) => first + i));
	return c;
}

/** The cut through the canvas from the left foot over the ridge to the right foot. */
const cutOf = ({ tent, half }: Hall, down = 0.02): V2[] => {
	const right = hullCut(tent).map(([x, y]): V2 => [Math.min(x, half), y - down]);
	return [
		...right
			.slice(1)
			.map(([x, y]): V2 => [-x, y])
			.reverse(),
		...right
	];
};

function floors(h: Hall, c: Loam): void {
	const { half, room, doors } = h;
	const y = FLOOR;
	// In pieces of a few metres, or a corner behind the eye would bend the picture on the boards.
	c.of(0x8a7355, 'floor');
	const n = 12;
	for (let i = 0; i < n; i++) {
		const at = (k: number) => -h.tent.deep + 0.1 + ((room.z1 + h.tent.deep - 0.1) * k) / n;
		c.quad([-half, y, at(i + 1)], [half, y, at(i + 1)], [half, y, at(i)], [-half, y, at(i)]);
	}
	for (const d of doors) {
		const [x0, x1] = [d.x - d.wide / 2, d.x + d.wide / 2];
		c.of(0x8a7355, 'floor').quad([x0, y, 0.1], [x1, y, 0.1], [x1, y, room.z1], [x0, y, room.z1]);
		c.of(0x6d6a63, 'steel').quad([x0, 0, 0.32], [x1, 0, 0.32], [x1, y, 0.1], [x0, y, 0.1]);
	}
}

/** The inner face of a long wall, bay by bay: below the boxes' boards, above the balcony's. */
function side(h: Hall, c: Loam, s: number): void {
	const { ribs, half, look, room, tent } = h;
	const x = s * (half - 0.01);
	const face = (
		z0: number,
		z1: number,
		y0: number,
		y1: number,
		stuff: Stuff,
		hue: number,
		out = 0
	) => {
		const u = x - s * out;
		const [a, b] = s > 0 ? [z0, z1] : [z1, z0];
		c.of(hue, stuff).pane(
			[u, y0, a],
			[u, y0, b],
			[u, y1, b],
			[u, y1, a],
			[a, y0],
			[b - a, y1 - y0]
		);
	};
	const top = Math.max(hullAt(tent, half), tent.eaves);
	const { y } = GALLERY;
	for (let i = 1; i < ribs.length; i++) {
		const [z1, z0] = [Math.min(ribs[i - 1]!, room.z1), Math.max(ribs[i]!, -tent.deep + 0.1)];
		if (z1 <= z0) continue;
		face(z0, z1, 0, 1.25, 'boards', look.wood);
		face(z0, z1, 1.25, y, 'boards', 0xd9c7a2);
		face(z0, z1, y, y + 1.05, 'boards', look.wood);
		face(z0, z1, y + 1.05, top, 'ornament', look.ceiling === 'stars' ? 0x31507c : 0xe7dcc0);
		const mid = (z0 + z1) / 2;
		if (z0 < room.z0 || z1 - z0 < 3) continue;
		face(mid - 0.8, mid + 0.8, 1.45, 2.45, 'pane', 0xffffff, 0.03);
		c.of(look.paint);
		for (const v of [1.41, 2.49]) c.box([x - s * 0.05, v, mid], [0.1, 0.09, 1.8]);
		for (const v of [-0.86, 0.86]) c.box([x - s * 0.05, 1.95, mid + v], [0.1, 1.1, 0.09]);
		c.box([x - s * 0.04, 1.25, mid], [0.08, 0.1, z1 - z0]);
		c.box([x - s * 0.04, y + 1.05, mid], [0.08, 0.1, z1 - z0]);
	}
}

/** The wall behind the porches, open where the doors are, with a painted arch round each. */
function front(h: Hall, c: Loam): void {
	const { doors, room, look } = h;
	const outline = cutOf(h);
	const all: V2[] = [[-h.half, 0], ...outline, [h.half, 0]];
	// The openings touch the floor, so the outline runs round them.
	const sorted = [...doors].sort((p, q) => q.x - p.x);
	for (const d of sorted) {
		const [a, b] = [d.x + d.wide / 2, d.x - d.wide / 2];
		all.push([a, 0], [a, d.high], [b, d.high], [b, 0]);
	}
	plate(c.of(0xe6d6ae, 'boards'), all, room.z1);
	const line = (y: number, hue: number, high: number) => {
		for (const s of [-1, 1]) {
			const side = doors[2]!.x + doors[2]!.wide / 2;
			const [x0, x1] = [side + 0.2, h.half];
			c.of(hue).box([(s * (x0 + x1)) / 2, y, room.z1 - 0.04], [x1 - x0, high, 0.08]);
		}
	};
	line(1.1, look.paint, 0.12);
	line(GALLERY.y - 0.1, look.paint, 0.22);
	for (const d of doors) porch(h, c, d);
	// A frieze over the doors, as wide as the nave.
	const { nave } = h;
	const [y0, y1] = [5.35, 6.55];
	const z = room.z1 - 0.03;
	c.of(look.paint, 'ornament').pane(
		...([
			[nave - 0.3, y0, z],
			[-nave + 0.3, y0, z],
			[-nave + 0.3, y1, z],
			[nave - 0.3, y1, z]
		] as const),
		[0, 0],
		[Math.round((2 * nave) / 1.2) * 1.2, 1.2]
	);
	c.of(look.wood, 'timber');
	for (const y of [y0 - 0.07, y1 + 0.07]) c.box([0, y, z - 0.03], [2 * nave - 0.5, 0.16, 0.14]);
}

/** One way in: boarded walls and ceiling, the back of the painted front, the leaves of the door
 * folded against the walls. */
function porch({ look }: Hall, c: Loam, d: Hall['doors'][number]): void {
	const [x0, x1, y, z0] = [d.x - d.wide / 2, d.x + d.wide / 2, d.high, -PORCH];
	const wall = (x: number, s: number) => {
		const [a, b] = s > 0 ? [z0, -0.02] : [-0.02, z0];
		const four: [V3, V3, V3, V3] = [
			[x, 0, b],
			[x, 0, a],
			[x, y, a],
			[x, y, b]
		];
		c.of(look.wood, 'boards').quad(...four);
	};
	wall(x0 + 0.015, 1);
	wall(x1 - 0.015, -1);
	c.of(0xe0d2ae, 'boards').quad([x1, y, z0], [x0, y, z0], [x0, y, -0.02], [x1, y, -0.02]);
	// The round head of the opening, seen from inside.
	const hole = door(d.x, d.wide, d.high);
	const ring: V2[] = [[x0, 0], [x0, y + 0.02], [x1, y + 0.02], [x1, 0], ...(hole as V2[])];
	plate(c.of(0xd8c69c, 'boards'), ring, -0.42);
	// Leaves of the door, open: planks with a pane in their upper half.
	const leaf = Math.min(d.wide / 2 - 0.1, 1.7);
	for (const s of [-1, 1]) {
		const x = d.x + s * (d.wide / 2 - 0.09);
		const mid = -0.6 - leaf / 2;
		const tall = d.high - d.wide * 0.35 - 0.1;
		c.of(look.paint, 'boards').box([x, tall / 2 + 0.06, mid], [0.07, tall, leaf]);
		c.of(0xffffff, 'pane').box([x, tall * 0.68, mid], [0.085, tall * 0.4, leaf - 0.4]);
		c.of(0xd8b45a, 'brass').box([x - s * 0.06, 1.08, mid - leaf / 2 + 0.12], [0.05, 0.26, 0.04]);
	}
	for (const z of [-1.3, -3.4])
		for (const s of [-1, 0, 1]) bulb(c, [d.x + s * d.wide * 0.3, y - 0.07, z], 0.05);
	// The frame round the opening on the hall's side.
	c.of(look.paint);
	const z = z0 - 0.05;
	for (const x of [x0 - 0.1, x1 + 0.1]) c.box([x, y / 2, z], [0.22, y, 0.1]);
	c.box([d.x, y + 0.11, z], [d.wide + 0.44, 0.24, 0.12]);
}

/** The gable at the far end: boards, a half-round window high up, a rail of coats. */
function back(h: Hall, c: Loam): void {
	const { tent, nave, look, half } = h;
	const z = -tent.deep + 0.21;
	const y = Math.min(tent.ridge - 6.4, 6.6);
	const r = 2.6;
	const arc = Array.from({ length: 17 }, (_, i): Pt => {
		const a = (i / 16) * Math.PI;
		return [Math.cos(a) * r, y + Math.sin(a) * r];
	});
	const all: V2[] = [[-half, 0], ...cutOf(h), [half, 0]];
	plate(c.of(0xdccba4, 'boards'), all, z, [arc]);
	plate(c.of(0xffffff, 'pane'), arc, z - 0.05);
	c.of(look.paint);
	arc.forEach((p, i) => {
		const q = arc[i + 1];
		if (q) c.beam([p[0], p[1], z + 0.04], [q[0], q[1], z + 0.04], 0.12, 0.16);
	});
	c.box([0, y - 0.05, z + 0.05], [r * 2 + 0.4, 0.14, 0.16]);
	const low = GALLERY.y;
	c.of(look.wood, 'boards').quad(
		[-half, low, z + 0.02],
		[half, low, z + 0.02],
		[half, low + 1.1, z + 0.02],
		[-half, low + 1.1, z + 0.02]
	);
	c.of(look.paint, 'ornament');
	for (const s of [-1, 1])
		c.pane(
			...([
				[s * (nave * 0.62) - 3, low + 1.5, z + 0.03],
				[s * (nave * 0.62) + 3, low + 1.5, z + 0.03],
				[s * (nave * 0.62) + 3, low + 2.7, z + 0.03],
				[s * (nave * 0.62) - 3, low + 2.7, z + 0.03]
			] as const),
			[0, 0],
			[6, 1.2]
		);
}

export function shell(h: Hall): Loam {
	const c = new Loam();
	floors(h, c);
	side(h, c, -1);
	side(h, c, 1);
	front(h, c);
	back(h, c);
	return c;
}
