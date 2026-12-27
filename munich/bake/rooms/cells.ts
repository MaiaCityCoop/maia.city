// The room's surfaces as a few ten thousand patches. Rays find out once which patches each of them
// sees; after that light is passed on from patch to patch as often as wanted, for every sun and
// lamp at the same time, without sending another ray.
import { chance, off } from './dice';
import { lamps, suns, throughPanes } from './direct';
import { type Lights, SETS } from './scene';
import type { Soup } from './mesh';
import type { Tree } from './tree';

const SPOTS = 8;
export const COLOURS = SETS.length * 3;

export class Cells {
	count = 0;
	private readonly known = new Map<number, number>();
	private readonly spots: number[][] = [];
	private readonly albedo: number[] = [];
	private readonly found: number[] = [];
	/** Light each patch sends out, per set and colour, but for what the sun lays on it directly. */
	light = new Float32Array(0);

	constructor(
		private readonly tree: Tree,
		private readonly soup: Soup,
		private readonly wide: number
	) {}

	/** The patch a triangle's point belongs to, seen from the side the ray came from. */
	at(t: number, x: number, y: number, z: number, dx: number, dy: number, dz: number): number {
		const { normals, albedo } = this.soup;
		let [nx, ny, nz] = [normals[t * 3]!, normals[t * 3 + 1]!, normals[t * 3 + 2]!];
		if (nx * dx + ny * dy + nz * dz > 0) [nx, ny, nz] = [-nx, -ny, -nz];
		const [ax, ay, az] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
		const side =
			ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
		const part = (v: number) => Math.floor(v / this.wide) + 512;
		const key = ((part(x) * 1024 + part(y)) * 1024 + part(z)) * 6 + side;
		let id = this.known.get(key);
		if (id === undefined) {
			id = this.count++;
			this.known.set(key, id);
			this.spots.push([]);
			this.albedo.push(0, 0, 0);
			this.found.push(0);
		}
		const spots = this.spots[id]!;
		if (this.found[id]! < 24) {
			for (let c = 0; c < 3; c++) this.albedo[id * 3 + c]! += albedo[t * 3 + c]!;
			this.found[id]!++;
			if (spots.length < SPOTS * 6)
				spots.push(x + nx * 0.004, y + ny * 0.004, z + nz * 0.004, nx, ny, nz);
		}
		return id;
	}

	/** Which patches every patch sees: `rays` each, -1 where the ray left through an opening. */
	private sees(rays: number, most: number): Int32Array {
		let links = new Int32Array(Math.max(this.count, 1) * 2 * rays).fill(-1);
		const way = new Float64Array(3);
		// Patches found on the way are asked in their turn, until no new ones appear.
		for (let id = 0; id < this.count && id < most; id++) {
			if ((id + 1) * rays > links.length) {
				const more = new Int32Array(links.length * 2).fill(-1);
				more.set(links);
				links = more;
			}
			const spots = this.spots[id]!;
			const many = spots.length / 6;
			for (let i = 0; i < rays; i++) {
				const s = (i % many) * 6;
				const [x, y, z] = [spots[s]!, spots[s + 1]!, spots[s + 2]!];
				off(i, rays, chance(id), spots[s + 3]!, spots[s + 4]!, spots[s + 5]!, way);
				const t = this.tree.nearest(x, y, z, way[0]!, way[1]!, way[2]!, 1e4);
				if (t < 0) continue;
				const f = this.tree.far;
				links[id * rays + i] = this.at(
					t,
					x + way[0]! * f,
					y + way[1]! * f,
					z + way[2]! * f,
					way[0]!,
					way[1]!,
					way[2]!
				);
			}
		}
		return links;
	}

	/** Lights all patches and passes the light on `bounces` times. */
	shine(lights: Lights, rays: number, fine: number, bounces: number): void {
		const most = 70_000;
		const links = this.sees(rays, most);
		const n = Math.min(this.count, most);
		const direct = new Float32Array(this.count * COLOURS);
		const sun = new Float32Array(this.count * COLOURS);
		for (let id = 0; id < n; id++) this.straight(id, lights, fine, direct, sun);
		const light = new Float32Array(this.count * COLOURS);
		const sum = new Float64Array(COLOURS);
		for (let round = 0; round <= bounces; round++)
			for (let id = 0; id < n; id++) {
				sum.fill(0);
				for (let i = 0; i < rays; i++) {
					const to = links[id * rays + i]!;
					if (to < 0) continue;
					const from = to * COLOURS;
					for (let c = 0; c < COLOURS; c++) sum[c]! += light[from + c]!;
				}
				const own = id * COLOURS;
				for (let c = 0; c < COLOURS; c++) {
					const white = this.albedo[id * 3 + (c % 3)]! / this.found[id]!;
					light[own + c] = white * ((direct[own + c]! + sun[own + c]!) / Math.PI + sum[c]! / rays);
				}
			}
		// Whoever looks at the patches asks for the spots of sunlight by themselves (sunspots.ts).
		for (let i = 0; i < light.length; i++) {
			const [id, c] = [Math.floor(i / COLOURS), (i % COLOURS) % 3];
			light[i]! -= ((this.albedo[id * 3 + c]! / this.found[id]!) * sun[i]!) / Math.PI;
		}
		this.light = light;
	}

	private straight(
		id: number,
		lights: Lights,
		fine: number,
		direct: Float32Array,
		sun: Float32Array
	): void {
		const spots = this.spots[id]!;
		const many = spots.length / 6;
		const own = id * COLOURS;
		const [p, n] = [
			[0, 0, 0],
			[0, 0, 0]
		];
		const add = (set: number, r: number, g: number, b: number, x: number, y: number, z: number) => {
			const facing = (x * n[0]! + y * n[1]! + z * n[2]!) / many;
			direct[own + set * 3]! += r * facing;
			direct[own + set * 3 + 1]! += g * facing;
			direct[own + set * 3 + 2]! += b * facing;
		};
		// The sun's own cosine is in its share already.
		const sunny = (set: number, r: number, g: number, b: number) => {
			sun[own + set * 3]! += r / many;
			sun[own + set * 3 + 1]! += g / many;
			sun[own + set * 3 + 2]! += b / many;
		};
		for (let s = 0; s < many; s++) {
			for (let c = 0; c < 3; c++) {
				p[c] = spots[s * 6 + c]!;
				n[c] = spots[s * 6 + 3 + c]!;
			}
			throughPanes(this.tree, lights, p, n, id * SPOTS + s, fine / many, add);
			suns(this.tree, lights, p, n, sunny);
			if (s < 2 || many < 3)
				lamps(this.tree, lights, p, n, 0.04, s < 2 && many > 2 ? half(add, many) : add);
		}
	}
}

type Add = (set: number, r: number, g: number, b: number, x: number, y: number, z: number) => void;
/** Two spots of a patch are enough for the lamps; they stand for all of its spots. */
const half =
	(add: Add, many: number): Add =>
	(set, r, g, b, x, y, z) =>
		add(set, (r * many) / 2, (g * many) / 2, (b * many) / 2, x, y, z);
