// The running steps of the moving stairs near the eye. Where a step is follows from the second
// alone; at both ends the steps run level for a moment, as real ones do, and sink into the floor.
import {
	DynamicDrawUsage,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	Matrix4,
	type ShaderMaterial,
	type Vector3
} from 'three';
import type { Ways } from './data';
import { dark, type DarkUniforms } from './dark';
import { Form, type Stuff } from './form';

/** Depth and rise of one step, metres a second along the slope, metres level at both ends. */
const TREAD = 0.4;
const RISE = 0.2;
export const SPEED = 0.5;
const LEVEL = 1.1;
const SEES = 45;
const MOST = 900;

const ALUMINIUM: Stuff = { colour: [0.36, 0.36, 0.37], rough: 0.36, metal: 0.85 };
const GROOVE: Stuff = { colour: [0.05, 0.05, 0.052], rough: 0.7 };
const YELLOW: Stuff = { colour: [0.72, 0.42, 0.02], rough: 0.5 };

/** One step a metre wide: a ribbed tread with yellow edges and a ribbed front. */
function step() {
	const f = new Form();
	const ribs = 26;
	for (let i = 0; i < ribs; i++) {
		const [a, b] = [i / ribs - 0.5, (i + 0.55) / ribs - 0.5];
		const edge = i < 1 || i >= ribs - 1;
		f.of(edge ? YELLOW : ALUMINIUM).quad([a, 0, 0], [b, 0, 0], [b, 0, -TREAD], [a, 0, -TREAD]);
		const c = (i + 1) / ribs - 0.5;
		f.of(GROOVE).quad([b, -0.008, 0], [c, -0.008, 0], [c, -0.008, -TREAD], [b, -0.008, -TREAD]);
		f.of(ALUMINIUM).quad([a, -RISE, 0], [b, -RISE, 0], [b, 0, 0], [a, 0, 0]);
		f.of(GROOVE).quad([b, -RISE, -0.008], [c, -RISE, -0.008], [c, 0, -0.008], [b, 0, -0.008]);
	}
	f.of(YELLOW).quad(
		[-0.5, 0.0005, 0],
		[0.5, 0.0005, 0],
		[0.5, 0.0005, -0.03],
		[-0.5, 0.0005, -0.03]
	);
	return f.build();
}

type Belt = {
	x: number;
	y: number;
	z: number;
	ux: number;
	uz: number;
	run: number;
	rise: number;
	wide: number;
	/** 1 carries up, -1 down; metres of the whole visible belt, on the plan. */
	way: number;
	long: number;
	/** Seconds that set it apart from the others. */
	phase: number;
};

/** Height over the foot at a place along the belt: level, a soft bend, the slope, and back. */
export function heightOn(run: number, rise: number, at: number): number {
	const slope = rise / run;
	const bend = 0.7;
	// Two soft corners: the slope sets in at 0 and ends at the run.
	const soft = (v: number) =>
		v < -bend ? 0 : v > bend ? v : ((v + bend) * (v + bend)) / (4 * bend);
	return slope * (soft(at) - soft(at - run));
}

const matrix = new Matrix4();

export class Moving {
	readonly object = new Group();
	private readonly belts: Belt[];
	private readonly mesh: InstancedMesh;
	private readonly material: ShaderMaterial;

	constructor(ways: Ways, u: DarkUniforms) {
		this.object.name = 'moving stairs';
		this.belts = ways.plans.flatMap(({ flights }) =>
			flights
				.filter((f) => f.kind !== 'stairs')
				.map(({ low, high, wide, kind }, i): Belt => {
					const [dx, dz] = [high[0] - low[0], high[2] - low[2]];
					const run = Math.hypot(dx, dz);
					return {
						...{ x: low[0], y: low[1], z: low[2], ux: dx / run, uz: dz / run, run, wide },
						...{ rise: high[1] - low[1], way: kind === 'up' ? 1 : -1 },
						...{ long: run + 2 * LEVEL, phase: i * 0.37 }
					};
				})
		);
		this.material = dark(u, { car: true });
		const g = step();
		const fixed = (size: number, value: number[]) => {
			const a = new Float32Array(MOST * size);
			for (let i = 0; i < MOST; i++) a.set(value, i * size);
			return new InstancedBufferAttribute(a, size);
		};
		g.setAttribute('aCar', fixed(4, [0, 1, -99, 0]));
		g.setAttribute('aDoors', fixed(3, [0, 0, 0]));
		// Both ends far ahead: a step always lies in a station and never in a tunnel.
		g.setAttribute('aPorts', fixed(2, [1e6, 2e6]));
		this.mesh = new InstancedMesh(g, this.material, MOST);
		this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		this.mesh.frustumCulled = false;
		// Before the unseen sheets over the stairs (entrances.ts), or from the street they were gone.
		this.object.renderOrder = -15;
		this.mesh.matrixAutoUpdate = false;
		this.object.add(this.mesh);
	}

	show(eye: Vector3, time: number, on: boolean): void {
		let n = 0;
		if (on)
			for (const b of this.belts) {
				const along = (eye.x - b.x) * b.ux + (eye.z - b.z) * b.uz;
				const t = Math.min(Math.max(along, 0), b.run);
				const far = Math.hypot(eye.x - b.x - b.ux * t, eye.z - b.z - b.uz * t);
				const high = b.y + (b.rise * t) / b.run;
				if (far > SEES || Math.abs(eye.y - high) > 14) continue;
				n = this.lay(b, time, n);
			}
		this.mesh.count = n;
		this.mesh.visible = n > 0;
		this.mesh.instanceMatrix.needsUpdate = true;
	}

	private lay(b: Belt, time: number, n: number): number {
		// Steps keep their tread on the plan, so the belt's speed there is the slope's share of it.
		const flat = SPEED * (b.run / Math.hypot(b.run, b.rise));
		const tread = Math.min((RISE * b.run) / b.rise, TREAD - 0.02);
		const shift = (((b.way * flat * (time + b.phase)) % tread) + tread) % tread;
		for (let at = shift; at < b.long && n < MOST; at += tread) {
			const d = at - LEVEL;
			const y = b.y + heightOn(b.run, b.rise, d) + 0.004;
			// The step's own x to the right, y up, -z on its way up.
			matrix.set(
				...([-b.uz * b.wide, 0, -b.ux, b.x + b.ux * d] as const),
				...([0, 1, 0, y] as const),
				...([b.ux * b.wide, 0, -b.uz, b.z + b.uz * d] as const),
				...([0, 0, 0, 1] as const)
			);
			matrix.toArray(this.mesh.instanceMatrix.array, n++ * 16);
		}
		return n;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.material.dispose();
	}
}
