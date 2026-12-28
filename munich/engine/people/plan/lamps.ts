// The street lamps. The map knows some hundreds of them; where it has none for a stretch, the
// city still has light, so the gaps are filled the way each street is lit in Munich.
import { CORE } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { type Walls, within } from '../../../city/outlines';
import { type Thing, type ThingKind, thing } from '../catalog';
import type { Floor } from '../floor';
import { chanceAt } from '../random';
import { drives, isBig, type Spot, type Street } from '../streets';
import { made } from '../../render/queue';
import type { Entry } from '../../yards/entry';
import { footing, headingOf, outlook, rightOf } from './kerbside';

/** Inside the lost city wall: between Stachus, Odeonsplatz, Isartor and Sendlinger Tor. */
const OLD_TOWN: [number, number][] = [
	[-690, -200],
	[-590, -330],
	[-330, -470],
	[40, -700],
	[330, -690],
	[430, -330],
	[560, 0],
	[520, 280],
	[330, 430],
	[-50, 580],
	[-420, 520],
	[-600, 370]
];
const oldTown = (x: number, z: number) => within(OLD_TOWN, x, z);
/** The busy shopping streets have clusters of round lights. */
const SHOPS = /^(Kaufinger|Neuhauser|Wein|Diener|Sendlinger Str|Rosen|Karlsplatz|Theatiner)/;

/** Lamps closer than this to another light nothing more. */
const GAP = { big: 27, small: 24, square: 17 } as const;
const WIRE_HEIGHT = 6.7;
/** Metres from the middle of a track to the nearest lamp: half a tram, what it sweeps in a bend, and
 * the post. */
const RAILS = 1.6;

/** The nearest point of a street, how far it is, and which way the street runs there. */
type Near = { street: Street; x: number; z: number; far: number; dx: number; dz: number };

/** Streets by the squares they pass, so that each lamp finds its own quickly. */
class Nearby {
	private cells = new Map<string, [Street, number][]>();
	constructor(streets: Street[]) {
		for (const s of streets)
			for (let i = 1; i < s.line.length; i++) {
				const [a, b] = [s.line[i - 1]!, s.line[i]!];
				const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12) + 1;
				const seen = new Set<string>();
				for (let k = 0; k <= n; k++) {
					const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
					const key = `${Math.floor(x / 24)},${Math.floor(z / 24)}`;
					if (seen.has(key)) continue;
					seen.add(key);
					const cell = this.cells.get(key);
					if (cell) cell.push([s, i]);
					else this.cells.set(key, [[s, i]]);
				}
			}
	}

	find(x: number, z: number): Near | null {
		let best: Near | null = null;
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++)
				for (const [street, at] of this.cells.get(
					`${Math.floor(x / 24) + i},${Math.floor(z / 24) + j}`
				) ?? []) {
					const [ax, az] = street.line[at - 1]!;
					const [bx, bz] = street.line[at]!;
					const [ex, ez] = [bx - ax, bz - az];
					const size = Math.hypot(ex, ez) || 1;
					const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / (size * size), 0), 1);
					const [px, pz] = [ax + ex * t, az + ez * t];
					const far = Math.hypot(px - x, pz - z);
					if (!best || far < best.far)
						best = { street, x: px, z: pz, far, dx: ex / size, dz: ez / size };
				}
		return best;
	}
}

export type Lamps = { things: Thing[]; mapped: number };

type Where = { walls: Walls; height: HeightAt; entry?: Entry };
export const placeLamps = (...given: Parameters<typeof lighting>): Lamps =>
	made(lighting(...given));

/** The same step by step, street by street. */
export function* lighting(
	spots: Spot[],
	streets: Street[],
	floor: Floor,
	{ walls, height, entry }: Where
): Generator<void, Lamps> {
	const near = new Nearby(streets.filter((s) => s.kind !== 'steps' && !s.kind.startsWith('rail')));
	const tracks = new Nearby(streets.filter((s) => s.kind === 'rail-tram'));
	yield;
	// Before a gateway and on the rails of a square no lamp is guessed.
	const kept: Entry = (x, z) =>
		(tracks.find(x, z)?.far ?? Infinity) < RAILS || (entry?.(x, z) ?? false);
	const work = new Work(floor, walls, height, near, kept);
	for (const [i, s] of spots.entries()) {
		if (s.kind === 'lamp') work.put(s.x, s.z, true);
		if (i % 256 === 255) yield;
	}
	const mapped = work.lamps.length;
	const order = [...streets].sort((a, b) => Number(isBig(b)) - Number(isBig(a)));
	for (const s of order) {
		if (drives(s) || s.kind === 'pedestrian') work.fill(s);
		yield;
	}
	yield* work.squares();
	return { things: work.things, mapped };
}

class Work {
	readonly things: Thing[] = [];
	readonly lamps: [number, number][] = [];
	private cells = new Map<string, [number, number][]>();

	constructor(
		private floor: Floor,
		private walls: Walls,
		private height: HeightAt,
		private near: Nearby,
		/** Where no lamp is guessed. */
		private kept: Entry
	) {}

	private lonely(x: number, z: number, gap: number): boolean {
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++)
				for (const [px, pz] of this.cells.get(
					`${Math.floor(x / 32) + i},${Math.floor(z / 32) + j}`
				) ?? [])
					if (Math.hypot(px - x, pz - z) < gap) return false;
		return true;
	}

	private add(lamp: Thing): void {
		this.things.push(lamp);
		this.lamps.push([lamp.x, lamp.z]);
		const key = `${Math.floor(lamp.x / 32)},${Math.floor(lamp.z / 32)}`;
		const cell = this.cells.get(key);
		if (cell) cell.push([lamp.x, lamp.z]);
		else this.cells.set(key, [[lamp.x, lamp.z]]);
	}

	/** One lamp at or near a point. A mapped one always comes; a filled one only where it fits. */
	put(x: number, z: number, mapped: boolean): boolean {
		const near = this.near.find(x, z);
		const extra = chanceAt(x, z, 4);
		if (near && !isBig(near.street) && near.street.width < 9 && this.hang(x, z, near, extra))
			return true;
		const at = footing(this.floor, x, z, 0.3) ?? (mapped ? this.squeeze(x, z) : null);
		if (!mapped && (!at || this.kept(...at))) return false;
		const [px, pz] = at ?? [x, z];
		const kind = this.kindFor(px, pz, near);
		this.floor.take(px, pz, 0.5);
		const kerb = kind === 'mast' ? this.floor.toward(px, pz, 14, this.floor.driven) : null;
		const heading = kerb ? headingOf(kerb.x, kerb.z) : outlook(this.floor, px, pz);
		this.add(thing(kind, px, pz, { heading, extra }));
		return true;
	}

	/** On an island in the road there is no room to spare, but a post still fits. */
	private squeeze(x: number, z: number): [number, number] | null {
		for (let d = 0.5; d < 12; d += 0.5)
			for (let k = 0; k < 32; k++) {
				const a = (k / 16) * Math.PI;
				const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
				if (this.floor.free(px, pz) && !this.walls.blocks(px, pz, 0.1)) return [px, pz];
			}
		return null;
	}

	private kindFor(x: number, z: number, near: Near | null): ThingKind {
		if (near && isBig(near.street) && near.far < 16) return 'mast';
		if (near && SHOPS.test(near.street.name)) return 'cluster';
		if (oldTown(x, z)) return 'candelabra';
		return near && drives(near.street) ? 'mast' : 'candelabra';
	}

	/** On a wire across a lane, when there is a tall enough house on both sides. */
	private hang(x: number, z: number, { dx, dz }: Near, extra: number): boolean {
		const [nx, nz] = [-dz, dx];
		const open = (px: number, pz: number) => !this.floor.wall(px, pz);
		const [a, b] = [1, -1].map((s) => this.floor.march(x, z, nx * s, nz * s, 14, open)) as [
			number,
			number
		];
		if (a + b > 17 || a + b < 4.5 || a >= 14 || b >= 14) return false;
		const high = (far: number) => {
			const [px, pz] = [x + nx * far, z + nz * far];
			const roof = this.walls.roof(px, pz);
			return roof !== null && roof - this.height(px, pz) > WIRE_HEIGHT + 0.6;
		};
		if (!high(a + 0.6) || !high(-b - 0.6)) return false;
		const [mx, mz] = [x + (nx * (a - b)) / 2, z + (nz * (a - b)) / 2];
		const heading = headingOf(dx, dz);
		this.add(thing('hung', mx, mz, { y: WIRE_HEIGHT, heading, extra }));
		this.things.push(thing('wire', mx, mz, { y: WIRE_HEIGHT, heading, long: a + b + 0.3 }));
		return true;
	}

	/** A street's own lamps stop short of the middle of a wide square, so what is still dark there
	 * gets rows of its own. A yard behind the houses stays dark. */
	*squares(): Generator<void, void> {
		for (let x = CORE.minX + 6; x < CORE.maxX; x += 6) {
			for (let z = CORE.minZ + 6; z < CORE.maxZ; z += 6)
				if (this.lonely(x, z, GAP.square) && this.floor.room(x, z, 1.5) && this.open(x, z))
					this.put(x, z, false);
			yield;
		}
	}

	/** Whether nothing stands between this place and the street it belongs to. */
	private open(x: number, z: number): boolean {
		const near = this.near.find(x, z);
		if (!near || !oldTown(x, z)) return false;
		const [dx, dz] = [(near.x - x) / (near.far || 1), (near.z - z) / (near.far || 1)];
		const clear = (px: number, pz: number) => !this.floor.wall(px, pz);
		return this.floor.march(x, z, dx, dz, near.far, clear) >= near.far;
	}

	/** Goes along a street and lights every stretch that is still dark. */
	fill(street: Street): void {
		const big = isBig(street);
		const gap = big ? GAP.big : GAP.small;
		let [walked, side] = [gap / 2, 1];
		for (let i = 1; i < street.line.length; i++) {
			const [ax, az] = street.line[i - 1]!;
			const [bx, bz] = street.line[i]!;
			const size = Math.hypot(bx - ax, bz - az) || 1;
			const heading = headingOf((bx - ax) / size, (bz - az) / size);
			const [rx, rz] = rightOf(heading);
			for (; walked < size; walked += 4) {
				const [x, z] = [ax + ((bx - ax) * walked) / size, az + ((bz - az) * walked) / size];
				if (this.floor.wall(x, z) || !this.lonely(x, z, gap)) continue;
				const off = drives(street) ? street.width / 2 + 0.8 : 2.4;
				side = -side;
				if (this.put(x + rx * off * side, z + rz * off * side, false)) walked += gap * 0.6;
			}
			walked -= size;
		}
	}
}
