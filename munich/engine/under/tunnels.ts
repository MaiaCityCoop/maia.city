// Which stretches of tunnel stand and are drawn: those near the eye, and only while it is below
// the street. A stretch is built when one first comes near it, a piece a frame.
import { Group, Mesh, type ShaderMaterial, Sphere, Vector3 } from 'three';
import type { InstancedBufferGeometry } from 'three';
import type { Ways } from './data';
import { LAMPS } from './dark.glsl';
import { spot } from './line';
import { buildStretch, type Stretch, stretchesOf } from './tunnel';

/** Metres from the eye within which a stretch is drawn, and within which it is built. */
const SEES = 420;
const BUILDS = 260;
/** Metres above or below the eye from which on floors of concrete hide it. */
const APART = 16;

type Entry = {
	part: Stretch;
	/** Places along it, x y z, every twenty metres, to measure from. */
	points: Float32Array;
	mesh?: Mesh;
	work?: Generator<void, InstancedBufferGeometry>;
};

export class Tunnels {
	readonly object = new Group();
	readonly stretches: Stretch[];
	private readonly entries: Entry[];

	constructor(
		private readonly ways: Ways,
		private readonly material: ShaderMaterial
	) {
		this.object.name = 'tunnels';
		this.stretches = stretchesOf(ways);
		const at = spot();
		const own = this.stretches.filter((part) => !part.lent);
		this.entries = own.map((part): Entry => {
			const n = Math.max(2, Math.ceil((part.to - part.from) / 20));
			const points = new Float32Array(n * 3);
			for (let i = 0; i < n; i++) {
				const s = part.from + ((part.to - part.from) * i) / (n - 1);
				ways.tracks[part.track]!.line.read(s, at);
				points.set([at.x, at.y, at.z], i * 3);
			}
			return { part, points };
		});
	}

	/** `all` builds whatever is near at once: after a cut, or for a still. */
	look(eye: Vector3, below: boolean, all: boolean): void {
		this.object.visible = below;
		if (!below) return;
		let built = false;
		for (const entry of this.entries) {
			const far = this.far(entry, eye);
			if (!entry.mesh && far < (all ? SEES : BUILDS) && (all || !built)) {
				this.build(entry, all);
				built = true;
			}
			if (entry.mesh) entry.mesh.visible = far < SEES;
		}
	}

	private far({ points }: Entry, eye: Vector3): number {
		let best = Infinity;
		for (let i = 0; i < points.length; i += 3) {
			if (Math.abs(points[i + 1]! + 2 - eye.y) > APART) continue;
			best = Math.min(best, Math.hypot(points[i]! - eye.x, points[i + 2]! - eye.z));
		}
		return best;
	}

	private build(entry: Entry, all: boolean): void {
		entry.work ??= buildStretch(this.ways, entry.part, LAMPS);
		let step = entry.work.next();
		while (all && !step.done) step = entry.work.next();
		if (!step.done) return;
		const mesh = new Mesh(step.value, this.material);
		mesh.name = `track ${this.ways.tracks[entry.part.track]!.name}`;
		mesh.matrixAutoUpdate = false;
		mesh.castShadow = false;
		// The instanced form of the geometry would hide the sphere it already has.
		mesh.geometry.boundingSphere ??= new Sphere(new Vector3(), 1e4);
		entry.mesh = mesh;
		entry.work = undefined;
		this.object.add(mesh);
	}

	dispose(): void {
		for (const { mesh } of this.entries) mesh?.geometry.dispose();
	}
}
