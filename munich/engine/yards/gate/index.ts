// The gateways near the eye: their gates, which open and shut with the city's clock and for whoever
// comes close, and all that hangs and leans in them. Floor, walls, ceiling and frame lie in the
// houses' own pile (shell.ts), so a gateway far away costs nothing more.
import { Group, Mesh } from 'three';
import type { House } from '../../facades/houses';
import { Soup } from '../../facades/soup';
import type { Stage } from '..';
import { gateAt, onWay, type WayIn } from '../plan';
import { shelterAt } from './dry';
import { furnish } from './furniture';
import { standsIn } from './solid';
import { wings } from './wings';

/** Metres from a gateway up to which its gate and its furniture are drawn. */
const REACH = { wings: 95, things: 58 } as const;
/** How far the eye may move before the list is made anew. */
const STEP = 9;
/** Milliseconds a frame may spend on it, and how high up one still sees anything of it. */
const [SPARE, ABOVE] = [1.4, 60];

type Kind = keyof typeof REACH;
type Job = { soup: Soup; left: WayIn[]; x: number; z: number };

/** One mesh of whatever `draw` makes of the ways around the eye, a few of them in each frame. */
class Around {
	readonly mesh: Mesh;
	private at?: { x: number; z: number };
	private job?: Job;
	/** The ways in the mesh as it stands. */
	near: WayIn[] = [];

	constructor(
		private ways: readonly WayIn[],
		private kind: Kind,
		material: Mesh['material'],
		private draw: (soup: Soup, way: WayIn) => void
	) {
		this.mesh = new Mesh(new Soup().geometry(), material);
		this.mesh.name = `gateways ${kind}`;
		this.mesh.receiveShadow = true;
		this.mesh.matrixAutoUpdate = false;
	}

	update(x: number, z: number, again = false): void {
		const moved = this.at ? Math.hypot(this.at.x - x, this.at.z - z) : Infinity;
		// A gate that turns while the list is being made anew: what stands in it already is out of date.
		if (again || (moved > STEP && !this.job)) this.job = this.begin(x, z);
		// A cut in a film: the first picture there has to be whole.
		if (this.job) this.work(moved > STEP * 4 || again ? Infinity : SPARE);
	}

	private begin(x: number, z: number): Job {
		const left = this.ways.filter((way) => {
			const [t, s] = onWay(way, x, z);
			return Math.hypot(Math.max(-t, t - way.length, 0), s) < REACH[this.kind];
		});
		this.near = [...left];
		return { soup: new Soup(), left, x, z };
	}

	private work(spare: number): void {
		const job = this.job!;
		const until = performance.now() + spare;
		while (job.left.length && performance.now() < until) this.draw(job.soup, job.left.pop()!);
		if (job.left.length) return;
		this.mesh.geometry.dispose();
		this.mesh.geometry = job.soup.geometry();
		this.mesh.visible = job.soup.corners > 0;
		this.at = { x: job.x, z: job.z };
		this.job = undefined;
	}
}

export const buildGates: Stage = ({ ways, blocks }) => {
	const object = new Group();
	object.name = 'gateways';
	const houses = new Map<number, House>(blocks.houses.map((h) => [h.i, h]));
	// A way whose house a landmark's model replaces has no walls to stand in.
	const drawn = ways.filter((w) => houses.has(w.outer.house) && houses.has(w.inner.house));
	const material = blocks.skin!;
	/** How far each gate stands open, in steps so small that nobody sees them. */
	const open = new Map<number, number>();
	const things = new Around(drawn, 'things', material, (soup, way) =>
		furnish(soup, way, (i) => houses.get(i))
	);
	const gates = new Around(drawn, 'wings', material, (soup, way) =>
		wings(soup, way, open.get(way.id) ?? 1)
	);
	object.add(things.mesh, gates.mesh);
	return {
		object,
		indoors: {
			floor: () => null,
			free: (x, y, z) =>
				things.near.some(
					(way) => y < Math.max(way.low, way.far) + 1 && standsIn(way, x, z, (i) => houses.get(i))
				)
					? false
					: null
		},
		update({ air, camera, above }) {
			object.visible = above < ABOVE;
			if (!object.visible) return;
			const { x, z } = camera.position;
			let turned = false;
			let nearest: WayIn | undefined;
			let least = 14;
			for (const way of drawn) {
				const [t, s] = onWay(way, x, z);
				const far = Math.hypot(Math.max(-t, t - way.length, 0), s);
				if (far > REACH.wings + STEP) continue;
				if (far < least) [nearest, least] = [way, far];
				const now = Math.round(gateAt(way, air.hour, far) * 40) / 40;
				if ((open.get(way.id) ?? 1) === now) continue;
				open.set(way.id, now);
				turned = true;
			}
			shelterAt(nearest);
			things.update(x, z);
			gates.update(x, z, turned);
		},
		dispose() {
			for (const { mesh } of [things, gates]) mesh.geometry.dispose();
		}
	};
};
