// What stands on a roof as a plain box: chimneys in groups, lift houses, air plants, domes of glass,
// rows of solar panels, wooden terraces. The old town models them into its crowns, the rest of the
// city draws them as copies of one box (roofscape.ts).
import football from '../../games/rooftop-football/manifest.json';
import type { Spot } from './frame';
import { pick, type House } from './houses';
import type { Rooftop } from './rooftop';

const PITCH = football.place.at as [number, number];
export type Matter = 'brick' | 'plaster' | 'metal' | 'panel' | 'dome' | 'wood';
export type Thing = {
	matter: Matter;
	/** The middle of its foot. */
	at: Spot;
	/** The way its first side runs, level and one metre long. */
	along: Spot;
	half: readonly [number, number];
	high: number;
	/** Radians by which it leans back; a solar panel faces the sun. */
	lean?: number;
	rgb: readonly [number, number, number];
};

type Plot = { x: number; z: number; dx: number; dz: number; along: Spot };

/** The box around a house, and the way its longest wall runs. */
function plotOf(h: House): Plot {
	const ring = h.rings[0]!;
	const [xs, zs] = [ring.map((s) => s.ax), ring.map((s) => s.az)];
	const [x, z] = [Math.min(...xs), Math.min(...zs)];
	const s = ring.reduce((a, b) => (b.length > a.length ? b : a));
	return {
		x,
		z,
		dx: Math.max(...xs) - x,
		dz: Math.max(...zs) - z,
		along: [(s.bx - s.ax) / s.length, 0, (s.bz - s.az) / s.length]
	};
}

const BRICK = [146, 98, 82] as const;
const RENDER = [
	[184, 174, 156],
	[166, 160, 150],
	[196, 188, 172]
] as const;

/** The lowest point of a roof under the four corners of a box. */
function lowest(roof: Rooftop, x: number, z: number, along: Spot, [a, b]: Thing['half']): number {
	let low = Infinity;
	for (const [u, v] of [
		[a, b],
		[a, -b],
		[-a, b],
		[-a, -b]
	] as const) {
		const y = roof.at(x + along[0] * u - along[2] * v, z + along[2] * u + along[0] * v);
		low = Math.min(low, y ?? low);
	}
	return low;
}

/** Whether a box stands on the roof with all four corners, a hand from its edge. */
function stands(roof: Rooftop, [x, , z]: Spot, along: Spot, [a, b]: Thing['half']): boolean {
	return [-1, 1].every((i) =>
		[-1, 1].every((j) => {
			const [u, v] = [(a + 0.15) * i, (b + 0.15) * j];
			return roof.at(x + along[0] * u - along[2] * v, z + along[2] * u + along[0] * v) !== null;
		})
	);
}

/**
 * Chimneys stand at the ridge, where the draught is best: plastered blocks one to three metres
 * long that take the flues of the whole house, along the ridge or across it on a party wall.
 */
export function chimneysOn(h: House, roof: Rooftop, size: number, most = 4): Thing[] {
	const matter = pick(h.seed, 51) < 0.4 ? 'brick' : 'plaster';
	const rgb = matter === 'brick' ? BRICK : RENDER[Math.floor(pick(h.seed, 52) * 3)]!;
	const ridges = roof.ridges();
	const all = ridges.reduce((n, r) => n + r.length, 0);
	const out: Thing[] = [];
	const left = Math.min(1 + Math.floor(size / 220), most);
	for (let i = 0; i < 16 && out.length < left; i++) {
		// A long ridge carries more of them than a short one.
		let far = pick(h.seed, 600 + i) * all;
		const ridge = ridges.find((r) => (far -= r.length) < 0);
		if (!ridge) break;
		const { from, way, length } = ridge;
		const u = length * (0.08 + 0.84 * pick(h.seed, 620 + i));
		const off = (pick(h.seed, 640 + i) - 0.5) * 1.6;
		const [x, z] = [from[0] + way[0] * u - way[2] * off, from[2] + way[2] * u + way[0] * off];
		const foot = roof.at(x, z);
		if (foot === null) continue;
		const along: Spot = pick(h.seed, 53) < 0.65 ? way : [-way[2], 0, way[0]];
		const half = [0.45 + pick(h.seed, 130 + i) ** 2 * 1.1, 0.33] as const;
		if (!stands(roof, [x, 0, z], along, half)) continue;
		if (out.some((o) => Math.hypot(o.at[0] - x, o.at[2] - z) < 3.2)) continue;
		// Its foot goes as deep as the slope falls away under its lowest corner.
		const deep = foot - lowest(roof, x, z, along, half) + 0.15;
		const at: Spot = [x, h.base + h.eaves + foot - deep, z];
		const high = from[1] - foot + deep + 0.9 + pick(h.seed, 120 + i) * 0.7;
		if (high < 5) out.push({ matter, at, along, half, high, rgb });
	}
	return out;
}

/** Keeps things on a deck apart from each other and away from its edge. */
class Deck {
	readonly out: Thing[] = [];
	private taken: { x: number; z: number; r: number }[] = [];
	constructor(
		private roof: Rooftop,
		private low: number,
		private along: Spot,
		/** Metres over the eaves at which it lies. */
		private level = 0
	) {}

	/** `beside`: it belongs to what stands there already and may touch it. */
	put(t: Omit<Thing, 'along' | 'at'>, x: number, z: number, room = 1, beside = false): boolean {
		const [a, b] = [t.half[0] + room, t.half[1] + room];
		const { along, roof } = this;
		const free = [-1, -0.5, 0, 0.5, 1].every((i) =>
			[-1, 0, 1].every((j) => {
				const y = roof.at(
					x + along[0] * a * i + along[2] * b * j,
					z + along[2] * a * i - along[0] * b * j
				);
				return y !== null && y < this.level + 0.05 && y > this.level - 0.9;
			})
		);
		const r = Math.max(...t.half);
		const full = this.taken.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r);
		if (!free || (full && !beside)) return false;
		this.taken.push({ x, z, r: r + 0.4 });
		this.out.push({ ...t, along, at: [x, this.low, z] });
		return true;
	}
}

/** Fans, pumps and hatches: grey zinc, white housings, a few in dull green. */
const PLANT = [
	[158, 154, 146],
	[204, 201, 192],
	[128, 124, 116],
	[112, 116, 104]
] as const;

/** A silver duct comes out of the lift house, runs along the roof and turns once. */
function duct(deck: Deck, h: House, { at, along, half }: Thing): void {
	const [long, short] = [1.8 + pick(h.seed, 275) * 2.4, 1.1 + pick(h.seed, 276) * 1.4];
	const [way, turn] = [277, 278].map((n) => (pick(h.seed, n) < 0.5 ? 1 : -1)) as [number, number];
	const skin = { matter: 'metal', high: 0.62, rgb: [186, 182, 172] } as const;
	const spot = (u: number, v: number) =>
		[at[0] + along[0] * u + along[2] * v, at[2] + along[2] * u - along[0] * v] as const;
	const u = (half[0] + long) * way;
	if (!deck.put({ ...skin, half: [long, 0.32] }, ...spot(u, 0), 0.3, true)) return;
	const end = (half[0] + 2 * long - 0.32) * way;
	deck.put({ ...skin, high: 0.58, half: [0.32, short] }, ...spot(end, short * turn), 0.3, true);
}

function plants(deck: Deck, h: House, { x, z, dx, dz }: Plot, size: number): void {
	// The old town is seen from its own towers; a dozen things stand on a thousand square metres.
	let left = h.core ? Math.min(2 + Math.floor(size / 95), 14) : Math.min(Math.floor(size / 170), 7);
	for (let i = 0; i < (h.core ? 40 : 22) && left; i++) {
		const [u, v] = [x + dx * pick(h.seed, 200 + i * 2), z + dz * pick(h.seed, 201 + i * 2)];
		const wide = pick(h.seed, 250 + i);
		// First the house of the lift and the stairs, then the fans and pipes.
		const big = size > 200 && i < 6 && deck.out.length < (size > 900 ? 2 : 1);
		const put = big
			? deck.put(
					{
						matter: 'plaster',
						half: [1.7 + wide * 1.9, 1.5 + wide * 0.5],
						high: 2.6,
						rgb: [172, 165, 152]
					},
					u,
					v
				)
			: deck.put(
					{
						matter: 'metal',
						half: [0.4 + wide * wide * 1.4, 0.35 + pick(h.seed, 290 + i) * 0.4],
						high: 0.4 + pick(h.seed, 340 + i) * 1.1,
						rgb: PLANT[Math.floor(pick(h.seed, 390 + i) * 4)]!
					},
					u,
					v
				);
		if (put) left--;
		if (put && big && h.core) duct(deck, h, deck.out.at(-1)!);
	}
}

/** Rows of one kind over the whole deck: panels to the sun, or domes that light the floor below. */
function rowsOf(deck: Deck, { x, z, dx, dz, along }: Plot, kind: 'panel' | 'dome'): void {
	const [cx, cz] = [x + dx / 2, z + dz / 2];
	const reach = Math.hypot(dx, dz) / 2;
	const [stepU, stepV] = kind === 'panel' ? [6.3, 1.9] : [5.2, 6.4];
	const thing =
		kind === 'panel'
			? { half: [2.95, 0.5] as const, high: 0.08, lean: 0.3, rgb: [38, 44, 62] as const }
			: { half: [0.6, 0.6] as const, high: 0.34, rgb: [206, 212, 214] as const };
	let left = kind === 'panel' ? 22 : 10;
	for (let v = -reach; v < reach && left; v += stepV)
		for (let u = -reach; u < reach && left; u += stepU) {
			const at = [cx + along[0] * u + along[2] * v, cz + along[2] * u - along[0] * v] as const;
			if (deck.put({ matter: kind, ...thing }, ...at, 0.7)) left--;
		}
}

/** A very deep house ends in a flat top between its slopes, and its plant stands up there. */
export function topOf(h: House, roof: Rooftop, size: number): Thing[] {
	if (size < 420) return [];
	const plot = plotOf(h);
	const deck = new Deck(roof, h.base + h.top, plot.along, roof.rise);
	plants(deck, h, plot, size * 0.6);
	return deck.out;
}

/** Everything on a flat roof of more than a hundred square metres. */
export function decksOn(h: House, roof: Rooftop, size: number): Thing[] {
	// On one of them there is a pitch, and nothing else (games/rooftop-football/roof).
	if (size < 110 || roof.at(...PITCH) !== null) return [];
	const plot = plotOf(h);
	const deck = new Deck(roof, h.base + h.eaves + Math.min(roof.low, 0), plot.along);
	if (size > (h.core ? 110 : 240)) plants(deck, h, plot, size);
	const chance = pick(h.seed, 270);
	if (chance < 0.17) rowsOf(deck, plot, 'panel');
	else if (chance < 0.42 && size > 260) rowsOf(deck, plot, 'dome');
	else if (chance < 0.6) {
		// Somebody up here has a terrace, with a box or two of green on it.
		const [u, v] = [plot.x + plot.dx * 0.5, plot.z + plot.dz * 0.5];
		const half = [2.4 + pick(h.seed, 271) * 1.6, 1.8] as const;
		if (deck.put({ matter: 'wood', half, high: 0.14, rgb: [136, 112, 88] }, u, v))
			deck.out.push({
				matter: 'wood',
				along: plot.along,
				at: [u + plot.along[2] * 1.5, deck.out[0]!.at[1], v - plot.along[0] * 1.5],
				half: [half[0], 0.22],
				high: 0.8,
				rgb: [72, 92, 52]
			});
	}
	return deck.out;
}
