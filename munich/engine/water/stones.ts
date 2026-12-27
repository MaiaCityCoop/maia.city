// Boulders and driftwood on the gravel and in the shallows. The bake knows their places; only
// those near the eye are drawn, as two draw calls.
import {
	type BufferGeometry,
	CylinderGeometry,
	DynamicDrawUsage,
	Group,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { weathered } from '../surface';
import { PROPS, type PropKind } from './file';
import type { Sheet } from './sheet';

/** Metres up to which they are drawn, and how far the eye moves before they are chosen anew. */
const REACH = 170;
const MOVE = 12;

export type Prop = { kind: PropKind; x: number; z: number; size: number; y: number };

/** Every stone, trunk and willow the bake has set, on the bed or the gravel where it lies. */
export function propsOn(sheet: Sheet): Prop[] {
	const flat = sheet.arrays.props as Float32Array;
	const out: Prop[] = [];
	for (let i = 0; i < flat.length; i += 4) {
		const [kind, x, z, size] = [PROPS[flat[i]!]!, flat[i + 1]!, flat[i + 2]!, flat[i + 3]!];
		if (!sheet.read(x, z) || sheet.here.edge < 0.4) continue;
		out.push({ kind, x, z, size, y: sheet.here.level + sheet.here.bed });
	}
	return out;
}

const noise = (x: number, y: number, z: number) =>
	Math.sin(x * 2.3 + y * 1.7) * 0.5 +
	Math.sin(y * 3.1 - z * 2.2) * 0.3 +
	Math.sin(z * 4.3 + x * 3.7) * 0.2;

/** A river stone: round, a little flat, no two sides alike. */
function boulder(): BufferGeometry {
	const g = new IcosahedronGeometry(0.5, 3);
	const at = g.getAttribute('position');
	for (let i = 0; i < at.count; i++) {
		const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
		const out = 1 + 0.17 * noise(x * 3, y * 3, z * 3) + 0.05 * noise(x * 9, y * 9 + 4, z * 9);
		at.setXYZ(i, x * out * 1.15, y * out * 0.72, z * out * 0.92);
	}
	g.computeVertexNormals();
	return g;
}

/** A trunk the last flood has left: bare, bent, with two stumps of branches. */
function trunk(): BufferGeometry {
	const bend = (g: CylinderGeometry, by: number) => {
		const at = g.getAttribute('position');
		for (let i = 0; i < at.count; i++) {
			const y = at.getY(i);
			at.setX(i, at.getX(i) * (1 + 0.16 * Math.sin(y * 9)) + by * Math.sin(y * 2.4));
			at.setZ(i, at.getZ(i) * (1 + 0.13 * Math.sin(y * 7 + 1)) + by * 0.5 * Math.cos(y * 3.1));
		}
		return g;
	};
	const stem = bend(new CylinderGeometry(0.035, 0.07, 1, 9, 12), 0.05);
	const one = bend(new CylinderGeometry(0.012, 0.026, 0.42, 6, 5), 0.03);
	one.rotateZ(0.9).translate(0.17, 0.16, 0);
	const two = bend(new CylinderGeometry(0.01, 0.022, 0.3, 6, 4), 0.02);
	two.rotateX(-1).translate(0, 0.3, -0.13);
	const g = mergeGeometries([stem, one, two]);
	g.rotateZ(Math.PI / 2);
	g.computeVertexNormals();
	return g;
}

const STONE = /* glsl */ `
	float grain = cityNoise(vCity.xz * 14.0 + vCity.y * 11.0) * 0.6 + cityNoise(vCity.xz * 47.0) * 0.4;
	float whole = cityHash(floor(vCity.xz * 0.7));
	diffuseColor.rgb = mix(vec3(0.27, 0.26, 0.23), vec3(0.47, 0.45, 0.4), whole) * (0.7 + 0.5 * grain);
	diffuseColor.rgb *= 0.65 + 0.35 * smoothstep(-0.5, 0.4, normalize(vUpward).y);`;
const WOOD = /* glsl */ `
	float fibre = cityNoise(vec2(dot(vCity.xz, vec2(3.0, 5.0)), vCity.y * 30.0)) * 0.5 + cityNoise(vCity.xz * 21.0) * 0.5;
	diffuseColor.rgb = mix(vec3(0.2, 0.175, 0.145), vec3(0.45, 0.42, 0.37), fibre);`;

export class Stones {
	readonly object = new Group();
	private readonly kinds: { kind: PropKind; mesh: InstancedMesh; props: Prop[] }[];
	private readonly last = new Vector3(Infinity, 0, 0);
	private readonly place = new Matrix4();
	private readonly turn = new Quaternion();
	private readonly scale = new Vector3();
	private readonly at = new Vector3();
	private readonly axis = new Vector3();

	constructor(props: readonly Prop[]) {
		const plain = (colour: string) =>
			weathered(new MeshStandardMaterial({ roughness: 0.86 }), { soak: 0.4, colour });
		const make = (kind: PropKind, shape: BufferGeometry, colour: string, most: number) => {
			const mesh = new InstancedMesh(shape, plain(colour), most);
			mesh.name = `${kind} of the river`;
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.frustumCulled = false;
			mesh.castShadow = mesh.receiveShadow = true;
			mesh.count = 0;
			this.object.add(mesh);
			return { kind, mesh, props: props.filter((p) => p.kind === kind) };
		};
		this.kinds = [make('stone', boulder(), STONE, 500), make('drift', trunk(), WOOD, 60)];
	}

	update(eye: Vector3): void {
		if (eye.distanceTo(this.last) < MOVE) return;
		this.last.copy(eye);
		const { place, turn, scale, at, axis } = this;
		for (const { kind, mesh, props } of this.kinds) {
			let n = 0;
			for (const p of props) {
				if (Math.hypot(p.x - eye.x, p.z - eye.z) > REACH || n >= mesh.instanceMatrix.count)
					continue;
				// The place itself is the dice: a stone lies the same way at every visit.
				const roll = Math.abs(Math.sin(p.x * 12.9 + p.z * 78.2) * 43758.5) % 1;
				axis.set(roll - 0.5, 3, 0.5 - roll).normalize();
				turn.setFromAxisAngle(axis, roll * 6.283);
				const flat = kind === 'stone' ? 0.8 + roll * 0.4 : 1;
				scale.set(p.size, p.size * flat, p.size);
				at.set(p.x, p.y + (kind === 'stone' ? 0.12 * p.size : 0.05 * p.size), p.z);
				mesh.setMatrixAt(n++, place.compose(at, turn, scale));
			}
			mesh.count = n;
			mesh.instanceMatrix.needsUpdate = true;
		}
	}

	dispose(): void {
		for (const { mesh } of this.kinds) {
			mesh.geometry.dispose();
			(mesh.material as MeshStandardMaterial).dispose();
			mesh.dispose();
		}
	}
}
