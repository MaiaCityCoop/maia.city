// The carriageways for whoever rolls: how far a place lies on one of them.
import type { Baked } from '../parts';
import { RANK, readStreets } from '../traffic/network/streets';
import { Grid } from './grid';
import { clamp } from './wish';

/** The carriageways as bands around their middle lines. */
export class Roads {
	private readonly grid: Grid;
	private readonly bands: Float32Array;

	constructor(baked: Baked) {
		const bands: number[] = [];
		for (const { kind, width, line } of readStreets(baked)) {
			if (!(RANK[kind]! > 1)) continue;
			for (let i = 1; i < line.length; i++) bands.push(...line[i - 1]!, ...line[i]!, width / 2);
		}
		this.bands = new Float32Array(bands);
		const boxes = new Float32Array((bands.length / 5) * 4);
		for (let i = 0; i < bands.length / 5; i++) {
			const [ax, az, bx, bz, r] = this.bands.subarray(i * 5, i * 5 + 5);
			boxes.set([Math.min(ax!, bx!) - r!, Math.min(az!, bz!) - r!], i * 4);
			boxes.set([Math.max(ax!, bx!) + r!, Math.max(az!, bz!) + r!], i * 4 + 2);
		}
		this.grid = new Grid(boxes);
	}

	/** 1 on a carriageway, 0 beside it, and in between over the width of a kerb stone. */
	on(x: number, z: number): number {
		const { grid, bands } = this;
		let deep = 0;
		const n = grid.near(x, z, 0.2);
		for (let k = 0; k < n; k++) {
			const i = grid.found[k]! * 5;
			const [ax, az] = [bands[i]!, bands[i + 1]!];
			const [ex, ez] = [bands[i + 2]! - ax, bands[i + 3]! - az];
			const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
			const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
			deep = Math.max(deep, (bands[i + 4]! - d) / 0.24 + 0.5);
		}
		return Math.min(deep, 1);
	}
}
