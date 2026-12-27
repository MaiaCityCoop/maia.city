// Draws the trains near the eye: every body of the same make in one call, its panes in another.
import {
	type BufferGeometry,
	DynamicDrawUsage,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	Matrix4,
	type ShaderMaterial,
	type Vector3
} from 'three';
import { newPose, type Pose } from '../../move/ride';
import { type Car, carsOf, type Look, poseCar } from '../cars';
import { dark, type DarkUniforms } from '../dark';
import { SHINING } from '../dark.glsl';
import type { Ways } from '../data';
import { spot } from '../line';
import type { Train, Trains } from '../trains';
import type { Stretch } from '../tunnel';
import { buildCarriage } from './body';
import { MAKES } from './makes';
import { planSheet, ROWS, signSheet } from './sheet';

/** Metres from the eye within which a train is drawn. */
const SEES = 420;
const MOST: Record<Look, number> = { 'u-head': 24, 'u-middle': 48, 's-head': 36, 's-middle': 36 };

type Kind = {
	body: InstancedMesh;
	panes: InstancedMesh;
	car: InstancedBufferAttribute;
	doors: InstancedBufferAttribute;
	ports: InstancedBufferAttribute;
	crowds: Uint8Array;
	count: number;
};

/** A car near the eye: its make, where it stands, and which of twelve crowds rides in it. */
export type Near = { look: Look; matrix: Matrix4; crowd: number };

const matrix = new Matrix4();
/** Left, up and ahead of a body as the columns of a matrix; `turned` looks the other way. */
export function matrixOf(p: Pose, turned: boolean, out: Matrix4): Matrix4 {
	const k = 1 / Math.max(Math.hypot(p.fx, p.fz), 1e-6);
	const [lx, lz] = [p.fz * k, -p.fx * k];
	const [ux, uy, uz] = [p.fy * lz, p.fz * lx - p.fx * lz, -p.fy * lx];
	const [c, s] = [Math.cos(p.lean ?? 0), Math.sin(p.lean ?? 0)];
	const w = turned ? -1 : 1;
	// Leaning to the left takes the roof to the left.
	return out.set(
		...[(lx * c - ux * s) * w, ux * c + lx * s, p.fx * w, p.x],
		...[-uy * s * w, uy * c, p.fy * w, p.y],
		...[(lz * c - uz * s) * w, uz * c + lz * s, p.fz * w, p.z],
		...([0, 0, 0, 1] as const)
	);
}

export const LOOKS = Object.keys(MOST) as Look[];

const skinsOf = (u: DarkUniforms, ways: Ways) => {
	const { goals, plans = [] } = ways.times;
	const rows = Float32Array.from({ length: ROWS }, (_, i) =>
		Math.max(
			plans.findIndex((p) => p.line === goals[i]?.line),
			0
		)
	);
	const own = {
		...{ ...u, tSheet: { value: signSheet(goals) }, uSheet: { value: ROWS } },
		...{ tPlans: { value: planSheet(plans) }, uPlans: { value: Math.max(plans.length, 1) } },
		uPlanOf: { value: rows }
	};
	return { skin: dark(own, { car: true }), glass: dark(own, { car: true, glass: true }) };
};

export class Fleet {
	readonly object = new Group();
	private readonly kinds: Partial<Record<Look, Kind>> = {};
	private skins?: ReturnType<typeof skinsOf>;
	private readonly pose = newPose();
	private readonly at = spot();
	/** Stretches of each track in order. */
	private readonly along: Stretch[][];
	private readonly near = new Float64Array(SHINING);
	drawn = 0;

	constructor(
		private readonly ways: Ways,
		private readonly u: DarkUniforms,
		stretches: readonly Stretch[]
	) {
		this.object.name = 'trains';
		this.along = ways.tracks.map((_, t) => stretches.filter((s) => s.track === t));
	}

	/** A make's meshes, put together the first time one is needed: nobody pays for it up there. */
	private kindOf(look: Look): Kind {
		const known = this.kinds[look];
		if (known) return known;
		this.skins ??= skinsOf(this.u, this.ways);
		const { body, panes } = buildCarriage(MAKES[look]);
		const most = MOST[look];
		const fresh = (size: number) => {
			const a = new InstancedBufferAttribute(new Float32Array(most * size), size);
			return a.setUsage(DynamicDrawUsage);
		};
		const [car, doors, ports] = [fresh(4), fresh(3), fresh(2)];
		const mesh = (g: BufferGeometry, how: ShaderMaterial) => {
			g.setAttribute('aCar', car);
			g.setAttribute('aDoors', doors);
			g.setAttribute('aPorts', ports);
			const m = new InstancedMesh(g, how, most);
			m.frustumCulled = false;
			m.matrixAutoUpdate = false;
			m.count = 0;
			this.object.add(m);
			return m;
		};
		const kind = {
			body: mesh(body, this.skins.skin),
			panes: mesh(panes, this.skins.glass),
			...{ car, doors, ports, crowds: new Uint8Array(most), count: 0 }
		};
		kind.panes.instanceMatrix = kind.body.instanceMatrix.setUsage(DynamicDrawUsage);
		kind.panes.renderOrder = 5;
		this.kinds[look] = kind;
		return kind;
	}

	/** Puts one more make together, for whoever is about to come down. */
	prepare(): void {
		const missing = LOOKS.find((look) => !this.kinds[look]);
		if (missing) this.kindOf(missing);
	}

	/** The cars nearest to the eye as they stood last, each with its place and what tells it apart. */
	around(eye: Vector3, far: number, most: number, out: (car: Near) => void): void {
		const found: (Near & { off: number })[] = [];
		for (const look in this.kinds) {
			const { body, crowds, count } = this.kinds[look as Look]!;
			for (let i = 0; i < count; i++) {
				const { array } = body.instanceMatrix;
				const [x, y, z] = [array[i * 16 + 12]!, array[i * 16 + 13]!, array[i * 16 + 14]!];
				const off = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
				if (off >= far) continue;
				const matrix = new Matrix4().fromArray(array, i * 16);
				found.push({ look: look as Look, matrix, crowd: crowds[i]!, off });
			}
		}
		found.sort((a, b) => a.off - b.off);
		for (const car of found.slice(0, most)) out(car);
	}

	/** Puts the trains of this second around the eye. */
	show(trains: Trains, eye: Vector3, below: boolean): void {
		this.object.visible = below;
		const { kinds, near, u } = this;
		near.fill(Infinity);
		for (const look in kinds) kinds[look as Look]!.count = 0;
		this.drawn = 0;
		for (const t of u.uTrain.value) t.x = -1;
		if (!below) return;
		for (let i = 0; i < trains.count; i++) {
			const train = trains.list[i]!;
			const { x, y, z } = this.ways.tracks[train.track]!.line.read(train.at, this.at);
			const far = Math.hypot(x - eye.x, z - eye.z);
			if (far > SEES + train.long / 2 || Math.abs(y - eye.y) > 14) continue;
			this.shine(train, far);
			const cars = carsOf(train.long);
			for (let k = 0; k < cars.length; k++) this.put(train, cars[k]!, k);
			this.drawn++;
		}
		for (const look in kinds) {
			const { body, panes, car, doors, ports, count } = kinds[look as Look]!;
			body.count = panes.count = count;
			body.visible = panes.visible = count > 0;
			body.instanceMatrix.needsUpdate = true;
			car.needsUpdate = doors.needsUpdate = ports.needsUpdate = true;
		}
	}

	/** Keeps the nearest trains as lights for the tunnel's walls. */
	private shine({ track, at, long }: Train, far: number): void {
		const { near } = this;
		let worst = 0;
		for (let i = 1; i < near.length; i++) if (near[i]! > near[worst]!) worst = i;
		if (far >= near[worst]!) return;
		near[worst] = far;
		// Where two tracks share a tunnel its walls know only one of them.
		const { lent } = this.stretchAt(track, at);
		const [own, mid] = lent ? [lent.track, at - lent.by] : [track, at];
		this.u.uTrain.value[worst]!.set(own, mid - long / 2, mid + long / 2, 1);
	}

	private stretchAt(track: number, at: number): Stretch {
		const list = this.along[track]!;
		let part = list[0]!;
		for (const s of list) if (s.from <= at) part = s;
		return part;
	}

	private put(train: Train, car: Car, k: number): void {
		const kind = this.kindOf(car.look);
		if (kind.count >= MOST[car.look]) return;
		const i = kind.count++;
		kind.crowds[i] = (k % 3) + 3 * ((train.track + train.slot) % 4);
		const { line } = this.ways.tracks[train.track]!;
		poseCar(line, train.at, car, this.pose);
		matrixOf(this.pose, car.turned, matrix).toArray(kind.body.instanceMatrix.array, i * 16);
		const at = train.at + car.at;
		const lead = car.look.endsWith('head') ? (car.turned ? 2 : 1) : 0;
		// Heads in the middle of a long S-Bahn couple to the next one and stay dark.
		const outer = Math.abs(car.at) + car.long / 2 > train.long / 2 - 1;
		kind.car.setXYZW(i, at, car.turned ? -1 : 1, train.track, outer ? lead : 0);
		const [left, right] = car.turned ? [train.right, train.left] : [train.left, train.right];
		kind.doors.setXYZ(i, left, right, train.goal);
		const part = this.stretchAt(train.track, at);
		kind.ports.setXY(i, part.open, part.to);
	}

	dispose(): void {
		for (const look in this.kinds) {
			const { body, panes } = this.kinds[look as Look]!;
			body.geometry.dispose();
			panes.geometry.dispose();
		}
	}
}
