// Keeps the modelled relief of the walls (relief.ts) around the eye: one mesh, built anew a few
// houses a frame as the eye moves on, and at once after a cut.
import type { Mesh, MeshStandardMaterial } from 'three';
import { solid } from './blocks';
import type { House } from './houses';
import { relief } from './relief';
import { Soup } from './soup';

/** How far around the eye the relief stands, and how far the eye may move before it is built anew. */
export const AROUND = 74;
const STEP = 14;
/** From higher up a sill is thinner than a pixel. */
const ABOVE = 45;
/** Milliseconds a frame may spend on it. */
const SPARE = 1.5;
type Placed = { h: House; x: number; z: number; r: number };
type Job = { soup: Soup; left: House[]; all: House[]; x: number; z: number };

function placed(h: House): Placed {
	const [xs, zs] = [h.rings[0]!.map((s) => s.ax), h.rings[0]!.map((s) => s.az)];
	const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
	return { h, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 };
}

export class Near {
	readonly mesh: Mesh;
	private houses: Placed[];
	private at?: { x: number; z: number };
	private job?: Job;

	constructor(houses: House[], material: MeshStandardMaterial) {
		this.houses = houses.filter((h) => h.core).map(placed);
		this.mesh = solid(new Soup().geometry(), material);
		this.mesh.name = 'relief';
		// The shader draws the shadow under every ledge already, and finer than a shadow map can.
		this.mesh.castShadow = false;
		this.mesh.visible = false;
	}

	update(x: number, z: number, above: number): void {
		this.mesh.visible = above < ABOVE;
		if (!this.mesh.visible) return;
		const moved = this.at ? Math.hypot(this.at.x - x, this.at.z - z) : Infinity;
		if (moved > STEP && !this.job) this.job = this.begin(x, z);
		// A cut in a film or a jump on the map: the first picture there has to be whole.
		if (moved > STEP * 4) {
			this.job = this.begin(x, z);
			this.work(Infinity);
		} else if (this.job) this.work(SPARE);
	}

	private begin(x: number, z: number): Job {
		const left = this.list(x, z);
		return { soup: new Soup(), left, all: [...left], x, z };
	}

	private list(x: number, z: number): House[] {
		return this.houses
			.map((p) => ({ h: p.h, far: Math.hypot(p.x - x, p.z - z) - p.r }))
			.filter(({ far }) => far < AROUND)
			.sort((a, b) => b.far - a.far)
			.map(({ h }) => h);
	}

	private work(spare: number): void {
		const { job } = this;
		if (!job) return;
		const until = performance.now() + spare;
		while (job.left.length && performance.now() < until)
			relief(job.soup, job.left.pop()!, job, job.all);
		if (job.left.length) return;
		this.mesh.geometry.dispose();
		this.mesh.geometry = job.soup.geometry();
		this.at = { x: job.x, z: job.z };
		this.job = undefined;
	}
}
