// What stands and lies between the glasses: half chickens, plates with nothing but bones on them,
// pretzels, spirals of radish, napkins and gingerbread hearts. One draw call for each kind, and only
// on tables one can make it out on.
import {
	type BufferGeometry,
	DynamicDrawUsage,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { pretzel } from '../../../lake/seehaus/glasses';
import { Mould, type V3 } from '../../../lake/seehaus/mould';
import { weathered } from '../../../surface';
import { type HallLight, inHall } from '../hall/light';
import type { Hall } from '../plan';
import { TABLE } from '../measure';
import { luck } from '../tables';

/** Metres up to which there is food on the tables, and how much of each kind is drawn at most. */
const REACH = 17;
const MOST = 260;

const CHINA: V3 = [0.78, 0.77, 0.73];
function china(m: Mould, r: number): void {
	m.tint = CHINA;
	m.turned(
		[0, 0, 0],
		[
			[r * 0.55, 0],
			[r * 0.64, 0.004],
			[r, 0.016],
			[r * 0.985, 0.019],
			[r * 0.62, 0.007],
			[0.001, 0.006]
		],
		26
	);
}
/** A lump with a skin, longer than wide; `at` its middle on the plate. */
function lump(m: Mould, at: V3, [a, h, b]: V3, tint: V3, turn = 0, sides = 12): void {
	const part = new Mould();
	part.tint = tint;
	const line = [
		[0.8, 0],
		[1, 0.3],
		[0.86, 0.68],
		[0.5, 0.93],
		[0.001, 1]
	] as const;
	part.turned([0, 0, 0], line, sides);
	const stood = new Matrix4().compose(
		new Vector3(...at),
		new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn),
		new Vector3(a, h, b)
	);
	m.join(part, stood);
}
const CRUST: V3 = [0.4, 0.145, 0.03];
/** Half a chicken, skin side up: breast, thigh and the bone of the leg; a slice of lemon by it. */
function chicken(): Mould {
	const m = new Mould();
	china(m, 0.122);
	lump(m, [-0.022, 0.006, -0.008], [0.068, 0.046, 0.047], CRUST, 0.35);
	lump(m, [0.042, 0.006, 0.022], [0.042, 0.036, 0.034], [0.34, 0.115, 0.024], -0.5);
	lump(m, [0.0, 0.007, -0.045], [0.034, 0.02, 0.018], [0.3, 0.1, 0.022], 0.9);
	m.tint = [0.36, 0.13, 0.03];
	m.tube(
		[
			[0.055, 0.026, 0.028],
			[0.085, 0.022, 0.042],
			[0.104, 0.024, 0.052]
		],
		[0.02, 0.011, 0.0065],
		8
	);
	m.tint = [0.72, 0.62, 0.46];
	m.tube(
		[
			[0.103, 0.024, 0.052],
			[0.112, 0.025, 0.056]
		],
		[0.0065, 0.008],
		7
	);
	m.tint = [0.75, 0.62, 0.12];
	m.turned(
		[-0.055, 0.008, 0.052],
		[
			[0.021, 0],
			[0.021, 0.005],
			[0.001, 0.005]
		],
		12
	);
	return m;
}
/** What is left of one. */
function bones(): Mould {
	const m = new Mould();
	china(m, 0.122);
	for (const [x, z, a, l] of [
		[-0.02, 0.01, 0.4, 0.05],
		[0.02, -0.02, 2.1, 0.04],
		[0.01, 0.035, 1.2, 0.045],
		[-0.045, -0.03, 2.8, 0.03]
	] as const) {
		m.tint = [0.62, 0.5, 0.33];
		const [c, s] = [Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5];
		m.tube(
			[
				[x - c, 0.014, z - s],
				[x, 0.018, z],
				[x + c, 0.014, z + s]
			],
			[0.0065, 0.0035, 0.0065],
			6
		);
	}
	lump(m, [0.05, 0.006, 0.02], [0.022, 0.012, 0.017], [0.3, 0.12, 0.035], 1, 7);
	m.tint = [0.82, 0.8, 0.76];
	m.box([-0.03, 0.022, 0.045], [0.07, 0.012, 0.045], 0.5);
	return m;
}
/** A white radish cut into one long spiral and drawn apart, on a small board, with chives by it. */
function radish(): Mould {
	const m = new Mould();
	m.tint = [0.42, 0.25, 0.11];
	m.slab([0, 0.006, 0], 0.24, 0.012, 0.13, 0.02, 0.002);
	const path: V3[] = [];
	const [turns, each] = [9, 10];
	for (let i = 0; i <= turns * each; i++) {
		const a = (i / each) * Math.PI * 2;
		const r = 0.027 - 0.008 * Math.abs(i / (turns * each) - 0.4);
		path.push([-0.085 + 0.17 * (i / (turns * each)), 0.041 + Math.cos(a) * r, Math.sin(a) * r]);
	}
	m.tint = [0.8, 0.8, 0.74];
	m.tube(path, 0.0042, 4);
	m.tint = [0.13, 0.24, 0.05];
	for (let i = 0; i < 9; i++)
		m.box(
			[-0.07 + i * 0.016, 0.014, 0.045 + 0.006 * Math.sin(i * 5)],
			[0.022, 0.003, 0.003],
			i * 1.7
		);
	return m;
}
/** A paper napkin, used, and one still folded. */
function napkin(): Mould {
	const m = new Mould();
	m.tint = [0.84, 0.83, 0.8];
	m.box([0.0, 0.0025, 0], [0.13, 0.004, 0.125], 0.3);
	lump(m, [0.11, 0, 0.02], [0.034, 0.03, 0.026], [0.8, 0.79, 0.76], 0.4, 7);
	return m;
}
/** A gingerbread heart with a border of icing and a ribbon; it lies on the boards. */
function heart(): Mould {
	const m = new Mould();
	const line: [number, number][] = Array.from({ length: 28 }, (_, i) => {
		const a = (i / 28) * Math.PI * 2;
		const x = 16 * Math.sin(a) ** 3;
		const z = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
		return [x * 0.0062, -z * 0.0062];
	});
	const face = (k: number, y: number, tint: V3) => {
		m.tint = tint;
		const mid = m.corner([0, y, 0], [0, 1, 0], [0, 0]);
		const first = m.corners;
		for (const [x, z] of line) m.corner([x * k, y, z * k], [0, 1, 0], [0, 0]);
		for (let i = 0; i < line.length; i++)
			m.index.push(mid, first + i, first + ((i + 1) % line.length));
	};
	face(1, 0.012, [0.23, 0.095, 0.03]);
	const rim = [...line, line[0]!];
	m.tint = [0.2, 0.08, 0.026];
	m.tube(
		rim.map(([x, z]): V3 => [x, 0.006, z]),
		0.0065,
		6
	);
	m.tint = [0.8, 0.77, 0.7];
	m.tube(
		rim.map(([x, z]): V3 => [x * 0.9, 0.0135, z * 0.9]),
		0.0035,
		5
	);
	// A few words nobody can read from here, as a wave of pink icing.
	m.tint = [0.7, 0.16, 0.24];
	const words = Array.from({ length: 41 }, (_, i): V3 => {
		const t = i / 40;
		return [
			-0.058 + 0.116 * t,
			0.0135,
			-0.018 + 0.012 * Math.sin(t * 44) * (0.6 + 0.4 * Math.sin(t * 9))
		];
	});
	m.tube(words, 0.0021, 4);
	m.tint = [0.06, 0.17, 0.5];
	m.tube(
		[
			[-0.05, 0.012, -0.07],
			[-0.09, 0.004, -0.13],
			[0.0, 0.004, -0.165],
			[0.09, 0.004, -0.12],
			[0.05, 0.012, -0.07]
		],
		0.0028,
		4
	);
	return m;
}

const KINDS = [chicken, bones, radish, () => pretzel(true), napkin, heart] as const;
type Lying = {
	kind: number;
	table: number;
	x: number;
	y: number;
	z: number;
	from: number;
	luck: number;
};

/** What lies on all tables of a hall, in its own metres: on the middle line, in front of each pair
 * of guests, where neither a glass nor an elbow is. */
export function servedOn(h: Hall): { things: Lying[]; stood: Float32Array } {
	const things: Lying[] = [];
	const stood: number[] = [];
	const one = new Matrix4();
	const up = new Vector3(0, 1, 0);
	h.tables.forEach((t, n) => {
		for (let i = 0; i < t.per; i++) {
			const own = h.n * 4096 + n * 8 + i;
			const roll = luck(own, 91);
			const kind =
				roll < 0.22
					? 0
					: roll < 0.4
						? 1
						: roll < 0.5
							? 2
							: roll < 0.76
								? 3
								: roll < 0.9
									? 4
									: roll < 0.925
										? 5
										: -1;
			if (kind < 0) continue;
			const along = ((i + 0.5) / t.per - 0.5) * TABLE.long + 0.03 * (luck(own, 92) - 0.5);
			const across = 0.05 * (luck(own, 93) - 0.5);
			const [x, z] = t.along ? [across, along] : [along, across];
			const y = t.y + TABLE.high + 0.0045;
			const size = kind === 3 ? 1.15 : kind === 5 ? 0.95 : 0.96;
			one.compose(
				new Vector3(t.x + x, y, t.z + z),
				new Quaternion().setFromAxisAngle(up, luck(own, 94) * Math.PI * 2),
				new Vector3(size, size, size)
			);
			stood.push(...one.elements);
			things.push({
				kind,
				table: n,
				x: t.x + x,
				y,
				z: t.z + z,
				from: kind === 1 ? 12.4 : 10.4,
				luck: luck(own, 95)
			});
		}
	});
	return { things, stood: new Float32Array(stood) };
}
/** How much of it is there: most at noon and in the early evening. */
export const mealsAt = (hour: number): number =>
	hour < 10.3 || hour > 23.4 ? 0 : hour < 15 ? 0.85 : hour < 17 ? 0.6 : hour < 21 ? 0.9 : 0.55;

function skin(light: HallLight): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.55, vertexColors: true }), {
		...{ soak: 0, snow: false },
		colour: /* glsl */ `
		// Crust is darker here and there, and shines with fat; dough has specks.
		float brown = smoothstep(0.12, 0.3, vColor.r - vColor.b) * step(vColor.b, 0.16);
		float spots = cityNoise(vCity.xz * 210.0) * 0.6 + cityNoise(vCity.xz * 610.0 + vCity.y * 300.0) * 0.4;
		diffuseColor.rgb *= 1.0 + brown * (spots * 1.3 - 0.62);`,
		rough: 'roughnessFactor = mix(0.5, 0.24 + 0.4 * spots, brown);'
	});
	return inHall(m, light);
}

/** Hangs in the hall's own metres. */
export class Food {
	readonly meshes: InstancedMesh[];
	private readonly served;
	private readonly skin: MeshStandardMaterial;

	constructor(h: Hall, light: HallLight) {
		this.served = servedOn(h);
		this.skin = skin(light);
		this.meshes = KINDS.map((make) => {
			const mesh = new InstancedMesh(shape(make()), this.skin, MOST);
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.frustumCulled = false;
			mesh.count = 0;
			return mesh;
		});
	}
	/** `eye` in the hall's own metres. */
	update(eye: Vector3, hour: number, reach = REACH): void {
		const { things, stood } = this.served;
		for (const mesh of this.meshes) mesh.count = 0;
		const meals = mealsAt(hour);
		things.forEach((t, i) => {
			if (t.luck >= meals || hour < t.from + t.luck) return;
			if (Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z) > reach) return;
			const mesh = this.meshes[t.kind]!;
			if (mesh.count === MOST) return;
			mesh.instanceMatrix.array.set(stood.subarray(i * 16, i * 16 + 16), mesh.count++ * 16);
		});
		for (const mesh of this.meshes) {
			mesh.visible = mesh.count > 0;
			if (!mesh.count) continue;
			mesh.instanceMatrix.clearUpdateRanges();
			mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
			mesh.instanceMatrix.needsUpdate = true;
		}
	}
	dispose(): void {
		for (const mesh of this.meshes) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
		this.skin.dispose();
	}
}
function shape(m: Mould): BufferGeometry {
	const g = m.geometry();
	g.deleteAttribute('uv');
	return g;
}
