// The rooms of the trams and the bus: no gap in the lining, nothing in the eye's way, a cushion and
// a pole wherever the table of cabins has one, and daylight that follows the street outside.
import { describe, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { BUS_CABIN, TRAM_CABINS } from '../engine/move/cabins';
import type { Cabin } from '../engine/move/ride';
import { planOf, type Room, roomOf, SILL, TOP } from '../engine/move/room';
import { aisleAt, wayAt } from '../engine/move/room/aisle';
import { BODIES, outsideOf } from '../engine/move/room/rooms';
import { GRAIN } from '../engine/move/room/stuff';
import { greyOf } from '../engine/render/develop';
import { sky } from '../engine/sky/uniforms';
import { CARRIAGE } from '../engine/under/dark.glsl';
import { CABIN } from '../engine/under/sight';

const CABINS: Record<string, Cabin> = { ...TRAM_CABINS, bus: BUS_CABIN };
const NAMES = Object.keys(CABINS);
const CELL = 0.2;
type V = [number, number, number];
type Face = { a: V; b: V; c: V; colour: V };

/** The faces of a room by the cells of a grid they touch, to find what a ray hits first. */
class Rays {
	readonly faces: Face[] = [];
	private readonly cells = new Map<string, number[]>();

	constructor(room: Room) {
		const at = room.body.getAttribute('position');
		const colour = room.body.getAttribute('aColour');
		const stuff = room.body.getAttribute('aStuff');
		const { index } = room.body;
		const get = (from: typeof at, i: number): V => [from.getX(i), from.getY(i), from.getZ(i)];
		const count = index ? index.count : at.count;
		for (let i = 0; i < count; i += 3) {
			const [p, q, r] = [i, i + 1, i + 2].map((k) => (index ? index.getX(k) : k));
			// What only the street sees must not hide a hole in the lining.
			if (Math.round(stuff.getW(p!)) === GRAIN.outer) continue;
			this.add({ a: get(at, p!), b: get(at, q!), c: get(at, r!), colour: get(colour, p!) });
		}
	}

	private add(f: Face): void {
		const ends = [0, 1, 2].map((k) => {
			const v = [f.a[k]!, f.b[k]!, f.c[k]!];
			// A little more than they fill: a ray goes from cell to cell in steps and cuts corners.
			return [Math.min(...v) - 0.04, Math.max(...v) + 0.04].map((x) => Math.floor(x / CELL));
		});
		const [x, y, z] = ends as [number[], number[], number[]];
		for (let i = x[0]!; i <= x[1]!; i++)
			for (let j = y[0]!; j <= y[1]!; j++)
				for (let k = z[0]!; k <= z[1]!; k++) {
					const name = `${i} ${j} ${k}`;
					const list = this.cells.get(name);
					if (list) list.push(this.faces.length);
					else this.cells.set(name, [this.faces.length]);
				}
		this.faces.push(f);
	}

	/** Metres to the first face, or Infinity after `far` metres. */
	hit(from: V, way: V, far = 14): { t: number; face?: Face } {
		let best = Infinity;
		let face: Face | undefined;
		const seen = new Set<string>();
		for (let t = 0; t < Math.min(far, best + CELL); t += CELL / 4) {
			const name = from.map((v, k) => Math.floor((v + way[k]! * t) / CELL)).join(' ');
			if (seen.has(name)) continue;
			seen.add(name);
			for (const i of this.cells.get(name) ?? []) {
				const d = meets(from, way, this.faces[i]!);
				if (d < best) [best, face] = [d, this.faces[i]!];
			}
		}
		return { t: best, face };
	}

	/** Metres from a point to the nearest corner or middle of a face within half a metre. */
	near(p: V, counts: (f: Face) => boolean = () => true): number {
		let best = Infinity;
		const [x, y, z] = p.map((v) => Math.floor(v / CELL)) as V;
		for (let i = x - 1; i <= x + 1; i++)
			for (let j = y - 1; j <= y + 1; j++)
				for (let k = z - 1; k <= z + 1; k++)
					for (const n of this.cells.get(`${i} ${j} ${k}`) ?? [])
						if (counts(this.faces[n]!)) best = Math.min(best, distance(p, this.faces[n]!));
		return best;
	}
}

const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];

function meets(from: V, way: V, { a, b, c }: Face): number {
	const [e, f] = [less(b, a), less(c, a)];
	const p = cross(way, f);
	const det = dot(e, p);
	if (Math.abs(det) < 1e-12) return Infinity;
	const s = less(from, a);
	const u = dot(s, p) / det;
	const q = cross(s, e);
	const v = dot(way, q) / det;
	const t = dot(f, q) / det;
	// A hair of overlap: two faces that share an edge leave no gap between them.
	return u < -1e-5 || v < -1e-5 || u + v > 1 + 1e-5 || t < 1e-4 ? Infinity : t;
}

/** Looks at a face in a fine raster: good to a centimetre or two for the small faces in here. */
function distance(p: V, { a, b, c }: Face): number {
	let best = Infinity;
	const n = 12;
	for (let i = 0; i <= n; i++)
		for (let j = 0; i + j <= n; j++) {
			const [u, v] = [i / n, j / n];
			const at = [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * u + (c[k]! - a[k]!) * v) as V;
			best = Math.min(best, Math.hypot(...less(at, p)));
		}
	return best;
}

const made = new Map(NAMES.map((name) => [name, roomOf(CABINS[name]!)]));
const rays = new Map(NAMES.map((name) => [name, new Rays(made.get(name)!)]));

/** The places for feet along the aisle: metres left and ahead. */
function* walk(cabin: Cabin): Generator<[number, number]> {
	for (let z = cabin.floor.back + 0.3; z <= cabin.floor.front - 0.3; z += 0.1) {
		const [right, left] = wayAt(cabin, z, 0.24) as [number, number];
		yield [right, z];
		yield [left, z];
	}
}

describe.each(NAMES)('the room of the %s', (name) => {
	const cabin = CABINS[name]!;
	const { floor, doors, seats } = cabin;
	const cast = rays.get(name)!;
	const { wall } = planOf(cabin);

	test('stays small, whole and inside its body', () => {
		const { body, triangles } = made.get(name)!;
		expect(triangles).toBeLessThan(22_000);
		const at = body.getAttribute('position');
		for (let i = 0; i < at.count; i++) {
			const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
			expect(Number.isFinite(x + y + z)).toBe(true);
			expect(Math.abs(x)).toBeLessThan(cabin.width / 2 + 0.03);
			expect(y).toBeGreaterThan(floor.up - 0.3);
			expect(y).toBeLessThan(cabin.height);
			expect(Math.abs(z)).toBeLessThan(cabin.length / 2 + 0.35);
		}
	});

	test('lets one see out through panes only', () => {
		const gaps: string[] = [];
		const eyes: V[] = [
			[-0.2, floor.up + 1.6, floor.back + 0.8],
			[-0.2, floor.up + 1.6, 0],
			[-0.2, floor.up + 1.6, floor.front - 0.8]
		];
		for (const eye of eyes)
			for (let yaw = 0.013; yaw < Math.PI * 2; yaw += 0.041)
				for (let pitch = -1.45; pitch < 1.5; pitch += 0.037) {
					const c = Math.cos(pitch);
					const way: V = [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c];
					if (cast.hit(eye, way).t < 14) continue;
					// Where the ray leaves the room: through a side, or through one of its ends.
					const side = (Math.sign(way[0]) * wall - eye[0]) / way[0];
					const end = ((way[2] > 0 ? floor.front : floor.back) - eye[2]) / way[2];
					if (end < side) continue;
					const [y, z] = [eye[1] + way[1] * side, eye[2] + way[2] * side];
					const pane = y > floor.up + SILL - 0.03 && y < floor.up + TOP + 0.03;
					const door =
						way[0] < 0 &&
						doors.some((d) => Math.abs(d.at[2] - z) < d.wide / 2 && y < floor.up + 2.1);
					if (!pane && !door) gaps.push(`${Math.sign(way[0])} ${y.toFixed(2)} ${z.toFixed(2)}`);
				}
		expect(gaps).toEqual([]);
	});

	test('is shut above the glass at both of its ends', () => {
		const { top } = planOf(cabin);
		const open: string[] = [];
		// The way through a joint is two metres high, that past the driver of a bus a hand less.
		for (const [end, z] of [
			[1, floor.front],
			[-1, floor.back]
		] as const)
			for (let y = cabin === BUS_CABIN && end > 0 ? 1.935 : 2.06; y < top - floor.up; y += 0.013)
				for (let x = -0.8; x <= 0.81; x += 0.2)
					if (cast.hit([x, floor.up + y, z - end * 0.5], [0, 0, end], 1).t > 1)
						open.push(`${end} ${x.toFixed(1)} ${y.toFixed(2)}`);
		expect(open).toEqual([]);
	});

	test('keeps the eye free, on foot and on every seat', () => {
		const close: string[] = [];
		// The loops hang where heads are, as they do: look.ts dissolves one that comes too near.
		const stands = (f: Face): boolean =>
			[f.a, f.b, f.c].some(([x, y]) => Math.abs(Math.abs(x) - 0.5) > 0.03 || y < floor.up + 1.5);
		for (const [x, z] of walk(cabin)) {
			const far = cast.near([x, floor.up + 1.6, z], stands);
			if (far < 0.14) close.push(`walks ${x.toFixed(2)} ${z.toFixed(1)}: ${far.toFixed(2)}`);
		}
		for (const { at, sit } of seats) {
			const far = cast.near([at[0], floor.up + (sit ? 1.2 : 1.6), at[2]], stands);
			if (far < 0.14) close.push(`${sit ? 'sits' : 'stands'} ${at[0]} ${at[2]}: ${far.toFixed(2)}`);
		}
		expect(close).toEqual([]);
	});
});

describe.each(NAMES)('what one finds in the %s', (name) => {
	const cabin = CABINS[name]!;
	const { floor, seats } = cabin;
	const cast = rays.get(name)!;

	test('has a cushion under everybody who sits, and none where one stands', () => {
		for (const { at, sit, single } of seats) {
			const side = Math.sign(at[0]);
			for (const x of single || !sit ? [at[0]] : [at[0], at[0] - side * 0.45]) {
				const { t } = cast.hit([x, floor.up + 1, at[2]], [0.001, -1, 0.001]);
				if (sit) expect(1 - t).toBeWithin(0.38, 0.5);
				else expect(1 - t).toBeLessThan(0.05);
			}
		}
	});

	test('has a pole wherever a hand is told to reach for one', () => {
		expect(cabin.poles?.length).toBeGreaterThan(0);
		for (const [x, , z] of cabin.poles!)
			for (const h of [0.95, 1.25, 1.6]) {
				const { t, face } = cast.hit([x + 0.2, floor.up + h, z], [-1, 0, 0], 1);
				expect(t).toBeWithin(0.12, 0.21);
				// Yellow, or the red and dark of what is fixed to it.
				expect(face!.colour[2]).toBeLessThan(0.25);
			}
	});

	test('leaves an aisle one can walk, without a jump', () => {
		const ends: [number, number] = [0, 0];
		let last: number[] | null = null;
		for (let z = floor.back; z < floor.front; z += 0.02) {
			const [right, left] = aisleAt(cabin, z, ends);
			expect(left - right).toBeGreaterThan(0.4);
			const now = [...ends];
			if (last) for (const k of [0, 1]) expect(Math.abs(now[k]! - last[k]!)).toBeLessThan(0.07);
			last = now;
		}
	});
});

describe('the light in there', () => {
	const [highL, lowL, highR, lowR] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
	const look = (sides: [number, number, number, number]) => {
		sky.uFill.value.setRGB(0.3, 0.33, 0.4);
		sky.uBounce.value.setRGB(0.1, 0.1, 0.09);
		sky.uLand.value.setRGB(1.2, 1.15, 1.1);
		outsideOf(sides, 1, highL, lowL);
		outsideOf(sides, -1, highR, lowR);
		return [highL, lowL, highR, lowR].map((v) => v.y) as [number, number, number, number];
	};

	test('is brighter on a square than in a lane, and finite everywhere', () => {
		const square = look([48, 48, 6, 6]);
		const lane = look([4, 4, 20, 20]);
		expect(square[0]).toBeGreaterThan(lane[0] * 1.3);
		for (const v of [...square, ...lane]) expect(v).toBeWithin(0.001, 3);
	});

	test('costs at most two calls for each of four bodies', () => {
		expect(BODIES * 2).toBeLessThanOrEqual(8);
	});

	// The sums of dark.ts: tubes at 0.69 m from the middle, 3.13 m over the rails.
	test('makes the white walls of an S-Bahn bright, and burns none of them out', () => {
		const grey = 0.165 / CABIN;
		const shows = (x: number, y: number, nx: number, ny: number): number => {
			let sum = CARRIAGE.soft * (0.96 + 0.04 * ny);
			for (const s of [0.69, -0.69]) {
				const r = Math.max(Math.hypot(s - x, 3.13 - y), 0.35);
				sum += (CARRIAGE.tubes * Math.max((nx * (s - x) + ny * (3.13 - y)) / r, 0)) / r;
			}
			return greyOf(0.66 * sum * grey);
		};
		for (let y = 1.6; y < 3.05; y += 0.1) expect(shows(1.34, y, -1, 0)).toBeWithin(0.4, 0.85);
		for (let x = -0.6; x < 0.6; x += 0.1) expect(shows(x, 3.12, 0, -1)).toBeWithin(0.25, 0.85);
	});
});
