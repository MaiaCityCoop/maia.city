// What fills the yards behind the houses: a tree or two, bicycle sheds, garages, bins. The map knows
// few of them, an aerial photograph shows them in nearly every block. They stand where houses close
// a place in on almost every side, away from streets, squares and parks.
import { WORLD, type Pt } from '../city/geo';
import { toPath, type Paths } from './clip';
import { hash, polygonsOf, rows } from './source';
import { bakeStreets, type Street } from './streets';

export type Yards = {
	trees: Pt[];
	/** Middle, turn in radians, length, depth and height in metres. */
	sheds: { at: Pt; turn: number; size: [number, number, number]; kind: number }[];
};
type Block = { rings: Paths; top: number };

const CELL = 24;
const STEP = 6.5;
const RAYS = 12;
const REACH = 40;

function inside(ring: Paths[number], x: number, z: number): boolean {
	const [X, Y] = [x * 1000, z * 1000];
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [a, b] = [ring[i]!, ring[j]!];
		if (a.Y > Y !== b.Y > Y && X < ((b.X - a.X) * (Y - a.Y)) / (b.Y - a.Y) + a.X) hit = !hit;
	}
	return hit;
}

/** Things by the squares their boxes touch. */
class Grid<T> {
	private cells = new Map<string, T[]>();
	put(item: T, xs: readonly number[], zs: readonly number[], room = 0): void {
		const span = (v: readonly number[]) => [
			Math.floor((v.reduce((a, b) => Math.min(a, b)) - room) / CELL),
			Math.floor((v.reduce((a, b) => Math.max(a, b)) + room) / CELL)
		];
		const [[i0, i1], [j0, j1]] = [span(xs), span(zs)] as [number[], number[]];
		for (let i = i0!; i <= i1!; i++)
			for (let j = j0!; j <= j1!; j++) {
				const key = `${i},${j}`;
				const cell = this.cells.get(key);
				if (cell) cell.push(item);
				else this.cells.set(key, [item]);
			}
	}
	at(x: number, z: number): readonly T[] {
		return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
	}
}

type Piece = { a: Pt; b: Pt; room: number };
const off = ({ a, b }: Piece, x: number, z: number) => {
	const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
	const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
	const s = Math.min(Math.max(t, 0), 1);
	return Math.hypot(a[0] + dx * s - x, a[1] + dz * s - z);
};

/** Metres a yard keeps from the middle of a street: a drive may enter it, a street may not. */
const roomFor = ({ kind, width }: Street) =>
	/^(service|footway|path|steps|cycleway|track)$/.test(kind) ? width / 2 + 1.6 : width / 2 + 9;

const OPEN = new Set(
	`pedestrian,plaza,park,garden,playground,pitch,track,construction,cemetery,meadow,railway,
	allotments,recreation_ground,brownfield,flowerbed,grave_yard,stadium,traffic_island`.split(/,\s*/)
);

function streetsAndSquares() {
	const pieces = new Grid<Piece>();
	for (const s of bakeStreets().streets)
		s.line.forEach((b, i) => {
			const a = s.line[i - 1];
			if (!a) return;
			const room = roomFor(s);
			pieces.put({ a, b, room }, [a[0], b[0]], [a[1], b[1]], room);
		});
	const open = new Grid<Paths>();
	for (const r of [...rows('land_use'), ...rows('water')]) {
		if (!OPEN.has(String(r.class)) && !r.subtype?.match(/^(river|lake|canal|stream|pond)$/))
			continue;
		for (const rings of polygonsOf(r.geometry))
			open.put(
				rings.map(toPath),
				rings[0]!.map((p) => p[0]),
				rings[0]!.map((p) => p[1])
			);
	}
	return (x: number, z: number) =>
		!pieces.at(x, z).some((p) => off(p, x, z) < p.room) &&
		!open.at(x, z).some((rings) => inside(rings[0]!, x, z));
}

export function bakeYards(blocks: readonly Block[]): Yards {
	const houses = new Grid<Block>();
	const edges = new Grid<Piece>();
	for (const b of blocks) {
		const outer = b.rings[0]!;
		houses.put(
			b,
			outer.map((p) => p.X / 1000),
			outer.map((p) => p.Y / 1000)
		);
		for (const ring of b.rings)
			ring.forEach((p, i) => {
				const q = ring[(i + 1) % ring.length]!;
				const [a, e]: Pt[] = [
					[p.X / 1000, p.Y / 1000],
					[q.X / 1000, q.Y / 1000]
				];
				edges.put({ a: a!, b: e!, room: 0 }, [a![0], e![0]], [a![1], e![1]], 7);
			});
	}
	const roof = (x: number, z: number) => {
		let top = 0;
		for (const b of houses.at(x, z))
			if (
				b.top > top &&
				inside(b.rings[0]!, x, z) &&
				!b.rings.slice(1).some((r) => inside(r, x, z))
			)
				top = b.top;
		return top;
	};
	/** Closed in by houses on nearly every side, as only a yard is. */
	const closed = (x: number, z: number) => {
		let hits = 0;
		for (let k = 0; k < RAYS; k++) {
			const [dx, dz] = [Math.cos((k / RAYS) * 2 * Math.PI), Math.sin((k / RAYS) * 2 * Math.PI)];
			for (let r = 3; r < REACH; r += 3)
				if (roof(x + dx * r, z + dz * r) > 6) {
					hits++;
					break;
				}
			if (hits + RAYS - k - 1 < 10) return false;
		}
		return true;
	};
	const free = streetsAndSquares();
	const out: Yards = { trees: [], sheds: [] };
	for (let x = WORLD.minX; x < WORLD.maxX; x += STEP)
		for (let z = WORLD.minZ; z < WORLD.maxZ; z += STEP) {
			const key = `${x.toFixed(1)}:${z.toFixed(1)}`;
			const chance = hash(key, 1);
			if (chance > 0.5) continue;
			const [px, pz] = [x + (hash(key, 2) - 0.5) * 4, z + (hash(key, 3) - 0.5) * 4];
			const near = edges.at(px, pz).map((e) => ({ e, d: off(e, px, pz) }));
			const wall = near.reduce((a, b) => (b.d < a.d ? b : a), { e: near[0]?.e, d: 7 });
			const shed = chance < 0.16;
			if (wall.d < (shed ? 2.2 : 3.4) || roof(px, pz) || !free(px, pz) || !closed(px, pz)) continue;
			if (!shed) out.trees.push([px, pz]);
			else if (wall.e && wall.d < 6.5) out.sheds.push(shedBy(wall.e, [px, pz], key));
		}
	return out;
}

/** A shed or a row of garages stands along the wall it is nearest to. */
function shedBy({ a, b }: Piece, at: Pt, key: string): Yards['sheds'][number] {
	const kind = Math.floor(hash(key, 4) * 4);
	const long = [3.2, 5.6, 2.2, 4.2][kind]! + hash(key, 5) * 1.4;
	return {
		at,
		turn: Math.atan2(b[1] - a[1], b[0] - a[0]),
		size: [long, [2.2, 3.6, 1.2, 2.4][kind]!, [2.2, 2.6, 1.3, 2.4][kind]!],
		kind
	};
}
