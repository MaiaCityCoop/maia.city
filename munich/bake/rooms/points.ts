// The grid of points a room's light is kept for: what arrives at each of them from all sides.
import { within } from '../../city/outlines';
import type { Room, V3 } from '../../engine/rooms/contract';
import type { Stand } from '../../engine/rooms/stand';
import type { Baked, LightMeta } from '../../engine/rooms/store';
import { type Cells, COLOURS } from './cells';
import { around, chance } from './dice';
import { lamps, throughPanes } from './direct';
import type { Soup } from './mesh';
import { type Lights, SETS } from './scene';
import type { Sunspots } from './sunspots';
import type { Tree } from './tree';

/** Points a room gets at most, whatever its size: they set the file's size. */
const MOST = 48_000;
/** More rays than this that see the back of a wall: the point lies inside a pillar or outside. */
const BURIED = 0.22;

export type Grid = Pick<LightMeta, 'min' | 'cell' | 'size'>;

export function gridOf(room: Room): Grid {
	// Out to the glass: the stone around a window is the brightest there is in a room.
	const xs = [...room.outline.map((p) => p[0]), ...room.windows.map((w) => w.at[0])];
	const zs = [...room.outline.map((p) => p[1]), ...room.windows.map((w) => w.at[2])];
	const low: V3 = [Math.min(...xs), 0, Math.min(...zs)];
	const high: V3 = [Math.max(...xs), room.height, Math.max(...zs)];
	const span = low.map((v, i) => high[i]! - v);
	const count = (cell: number) => span.reduce((n, s) => n * Math.ceil(s / cell), 1);
	let cell = room.cell ?? 0.5;
	while (!room.cell && count(cell) > MOST) cell += 0.02;
	const size = span.map((s) => Math.ceil(s / cell)) as V3;
	const min = low.map((v, i) => v - (size[i]! * cell - span[i]!) / 2) as V3;
	return { min, cell: Number(cell.toFixed(2)), size };
}

export class Points {
	readonly count: number;
	private readonly links: Int32Array;
	private readonly good: Uint8Array;

	constructor(
		private readonly grid: Grid,
		private readonly tree: Tree,
		private readonly soup: Soup,
		private readonly rays: number
	) {
		const [w, h, d] = grid.size;
		this.count = w * h * d;
		this.links = new Int32Array(this.count * rays).fill(-1);
		this.good = new Uint8Array(this.count);
	}

	place(i: number): V3 {
		const { min, cell, size } = this.grid;
		const [w, h] = size;
		return [
			min[0] + ((i % w) + 0.5) * cell,
			min[1] + ((Math.floor(i / w) % h) + 0.5) * cell,
			min[2] + (Math.floor(i / (w * h)) + 0.5) * cell
		];
	}

	/** Looks around from every point; what it sees become the first patches. */
	look(stand: Stand, cells: Cells): void {
		const { tree, soup, rays, links } = this;
		const way = new Float64Array(3);
		for (let i = 0; i < this.count; i++) {
			const [x, y, z] = this.place(i);
			if (!this.belongs(stand, x, y, z)) continue;
			let backs = 0;
			for (let k = 0; k < rays; k++) {
				around(k, rays, chance(i), way);
				const [dx, dy, dz] = [way[0]!, way[1]!, way[2]!];
				const t = tree.nearest(x, y, z, dx, dy, dz, 1e4);
				if (t < 0) continue;
				const { normals } = soup;
				const back = normals[t * 3]! * dx + normals[t * 3 + 1]! * dy + normals[t * 3 + 2]! * dz > 0;
				if (back && ++backs > rays * BURIED) break;
				const f = tree.far;
				links[i * rays + k] = back
					? -2
					: cells.at(t, x + dx * f, y + dy * f, z + dz * f, dx, dy, dz);
			}
			this.good[i] = backs > rays * BURIED ? 0 : 1;
		}
	}

	private belongs(stand: Stand, x: number, y: number, z: number): boolean {
		if (stand.floor(x, z) !== null || this.beside(stand.room, x, z)) return true;
		return stand.room.windows.some(({ at, out, w, h }) => {
			const [dx, dy, dz] = [at[0] - x, y - at[1], at[2] - z];
			const deep = dx * out[0] + dz * out[1];
			const aside = Math.abs(dx * out[1] - dz * out[0]);
			return deep > 0 && deep < 4 && aside < w / 2 + 0.3 && dy > -0.3 && dy < h;
		});
	}

	/** Points just outside the outline still colour the wall they are next to. */
	private beside({ outline }: Room, x: number, z: number): boolean {
		const c = this.grid.cell * 0.4;
		return (
			within(outline, x + c, z) ||
			within(outline, x - c, z) ||
			within(outline, x, z + c) ||
			within(outline, x, z - c)
		);
	}

	gather(cells: Cells, lights: Lights, spots: Sunspots, fine: number): Baked[] {
		const { rays, links, count, tree, good, grid } = this;
		const sets = SETS.map(
			(): Baked => ({
				mean: new Float32Array(count * 3),
				lean: new Float32Array(count * 3)
			})
		);
		const sum = new Float64Array(COLOURS);
		const side = new Float64Array(SETS.length * 3);
		const way = new Float64Array(3);
		const put = (s: number, r: number, g: number, b: number, x: number, y: number, z: number) => {
			const k = 1 / (4 * Math.PI);
			const at = s * 3;
			sum[at]! += r * k;
			sum[at + 1]! += g * k;
			sum[at + 2]! += b * k;
			const much = (0.21 * r + 0.72 * g + 0.07 * b) * k;
			side[at]! += much * x;
			side[at + 1]! += much * y;
			side[at + 2]! += much * z;
		};
		const whole = (4 * Math.PI) / rays;
		for (let i = 0; i < count; i++) {
			if (!good[i]) continue;
			sum.fill(0);
			side.fill(0);
			for (let k = 0; k < rays; k++) {
				const to = links[i * rays + k]!;
				if (to < 0) continue;
				around(k, rays, chance(i), way);
				const at = to * COLOURS;
				for (let s = 0; s < SETS.length; s++) {
					const [r, g, b] = [
						cells.light[at + s * 3]!,
						cells.light[at + s * 3 + 1]!,
						cells.light[at + s * 3 + 2]!
					];
					if (r + g + b > 0) put(s, r * whole, g * whole, b * whole, way[0]!, way[1]!, way[2]!);
				}
			}
			const p = this.place(i);
			throughPanes(tree, lights, p, null, -1, fine, put);
			spots.shine(tree, p, i, put);
			lamps(tree, lights, p, null, (grid.cell * 0.5) ** 2, put);
			sets.forEach(({ mean, lean }, s) => {
				const much = 0.21 * sum[s * 3]! + 0.72 * sum[s * 3 + 1]! + 0.07 * sum[s * 3 + 2]!;
				for (let c = 0; c < 3; c++) {
					mean[i * 3 + c] = sum[s * 3 + c]!;
					lean[i * 3 + c] = much > 0 ? side[s * 3 + c]! / much : 0;
				}
			});
		}
		this.smooth(sets);
		this.fill(sets);
		return sets;
	}

	/** Evens out what chance has left between points that see each other. */
	private smooth(sets: Baked[]): void {
		const [w, h, d] = this.grid.size;
		const steps = [1, w, w * h];
		const wide = [w, h, d];
		// Per point one bit for each way (x, y, z) in which the next point is in plain sight.
		const open = new Uint8Array(this.count);
		for (let i = 0; i < this.count; i++) {
			const [x, y, z] = this.place(i);
			const at = [i % w, Math.floor(i / w) % h, Math.floor(i / (w * h))];
			steps.forEach((step, k) => {
				if (at[k]! + 1 >= wide[k]! || !this.good[i] || !this.good[i + step]) return;
				const way = [Number(k === 0), Number(k === 1), Number(k === 2)] as V3;
				if (!this.tree.blocked(x, y, z, ...way, this.grid.cell)) open[i]! |= 1 << k;
			});
		}
		for (const { mean, lean } of sets)
			for (const list of [mean, lean]) {
				const old = list.slice();
				for (let i = 0; i < this.count; i++) {
					if (!this.good[i]) continue;
					for (let c = 0; c < 3; c++) {
						let [sum, n] = [old[i * 3 + c]! * 2, 2];
						const take = (from: number) => {
							sum += old[from * 3 + c]!;
							n++;
						};
						steps.forEach((step, k) => {
							if (open[i]! & (1 << k)) take(i + step);
							if (i >= step && open[i - step]! & (1 << k)) take(i - step);
						});
						list[i * 3 + c] = sum / n;
					}
				}
			}
	}

	/** Points inside walls take the light of their neighbours, so that no wall looks into the dark. */
	private fill(sets: Baked[]): void {
		const [w, h, d] = this.grid.size;
		const good = this.good.slice();
		for (let round = 0; round < 6; round++) {
			const before = good.slice();
			for (let i = 0; i < this.count; i++) {
				if (before[i]) continue;
				const [x, y, z] = [i % w, Math.floor(i / w) % h, Math.floor(i / (w * h))];
				const near: number[] = [];
				for (let dz = -1; dz <= 1; dz++)
					for (let dy = -1; dy <= 1; dy++)
						for (let dx = -1; dx <= 1; dx++) {
							const [a, b, c] = [x + dx, y + dy, z + dz];
							if (a < 0 || b < 0 || c < 0 || a >= w || b >= h || c >= d) continue;
							const j = a + w * (b + h * c);
							if (before[j]) near.push(j);
						}
				if (!near.length) continue;
				good[i] = 1;
				for (const { mean, lean } of sets)
					for (let c = 0; c < 3; c++) {
						mean[i * 3 + c] = near.reduce((n, j) => n + mean[j * 3 + c]!, 0) / near.length;
						lean[i * 3 + c] = near.reduce((n, j) => n + lean[j * 3 + c]!, 0) / near.length;
					}
			}
		}
	}

	/** Mean light of a set where people stand. */
	key({ mean }: Baked, stand: Stand): number {
		let [sum, n] = [0, 0];
		for (let i = 0; i < this.count; i++) {
			const [x, y, z] = this.place(i);
			if (!this.good[i] || y > 5 || stand.floor(x, z) === null) continue;
			sum += 0.21 * mean[i * 3]! + 0.72 * mean[i * 3 + 1]! + 0.07 * mean[i * 3 + 2]!;
			n++;
		}
		return n ? sum / n : 0;
	}
}
