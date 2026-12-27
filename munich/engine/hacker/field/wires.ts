// Draws the overhead line: every wire a ribbon that turns to the eye and never gets thinner than a
// pixel; it gets fainter instead. And the masts that hold it, of angles and flat bars.
import {
	BufferAttribute,
	DoubleSide,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	InstancedMesh,
	type Material,
	Matrix4,
	Mesh,
	ShaderMaterial
} from 'three';
import type { Stuff } from '../kit/form';
import { Form } from '../kit/form';
import { TURN } from '../plan';
import type { Frame } from '../../part';
import { MAST, type Overhead, type Wire } from './overhead';

const ribbon = () =>
	new ShaderMaterial({
		uniforms: { uPixel: { value: 0.001 }, uLight: { value: 1 } },
		vertexShader: /* glsl */ `
		attribute vec4 from;
		attribute vec4 to;
		uniform float uPixel;
		varying float vSolid;
		varying float vSide;
		varying float vPale;
		void main() {
			vec4 a = viewMatrix * vec4(from.xyz, 1.0), b = viewMatrix * vec4(to.xyz, 1.0);
			float near = -0.4;
			if (a.z > near && b.z > near) { gl_Position = vec4(2.0); return; }
			if (a.z > near) a = mix(a, b, (near - a.z) / (b.z - a.z));
			if (b.z > near) b = mix(b, a, (near - b.z) / (a.z - b.z));
			vec4 p = mix(a, b, position.y);
			vec3 side = normalize(cross(normalize(b.xyz - a.xyz), p.xyz));
			float far = length(p.xyz);
			float pixel = far * uPixel;
			float wide = from.w * 0.001;
			vSolid = clamp(wide * 2.0 / pixel, 0.0, 1.0) * smoothstep(760.0, 260.0, far);
			vSide = position.x;
			vPale = step(0.04, wide);
			p.xyz += side * position.x * (max(wide, pixel * 0.5) + pixel * 0.5);
			gl_Position = projectionMatrix * p;
			if (vSolid < 0.025) gl_Position = vec4(2.0);
		}`,
		fragmentShader: /* glsl */ `
		uniform float uLight;
		varying float vSolid;
		varying float vSide;
		varying float vPale;
		void main() {
			float edge = smoothstep(1.0, 0.45, abs(vSide));
			vec3 colour = mix(vec3(0.045, 0.042, 0.038), vec3(0.24, 0.2, 0.17), vPale);
			gl_FragColor = vec4(colour * uLight, vSolid * edge);
		}`,
		...{ side: DoubleSide, transparent: true, depthWrite: false }
	});

const GREY: Stuff = { kind: 'plain', colour: 0x8c908c, rough: 0.7 };

/** Half as wide as the foot of a mast. */
export const FOOT = 0.5;
/** A mast of four angles that lean towards each other, with flat bars crossing between them. */
export function mastShape(): Form {
	const f = new Form();
	const wide = (y: number) => 0.36 - (0.22 * y) / MAST;
	f.of({ kind: 'concrete', colour: 0x8c877c, rough: 0.95 });
	f.box([-FOOT, -0.5, -FOOT], [FOOT, 0.42, FOOT], 'b');
	f.of(GREY);
	const corner = (y: number, i: number, j: number) => [i * wide(y), y, j * wide(y)] as const;
	for (const i of [-1, 1])
		for (const j of [-1, 1]) f.bar(corner(0.4, i, j), corner(MAST, i, j), [1, 0, 0], 0.09, 0.09);
	const n = 12;
	for (let k = 0; k < n; k++) {
		const [y0, y1] = [0.4 + ((MAST - 0.4) * k) / n, 0.4 + ((MAST - 0.4) * (k + 1)) / n];
		const way = k % 2 ? 1 : -1;
		for (const j of [-1, 1]) {
			f.bar(corner(y0, -way, j), corner(y1, way, j), [0, 1, 0], 0.06, 0.012);
			f.bar(corner(y0, j, -way), corner(y1, j, way), [0, 1, 0], 0.06, 0.012);
		}
	}
	return f;
}

function ribbons(wires: readonly Wire[]): InstancedBufferGeometry {
	const g = new InstancedBufferGeometry();
	g.setAttribute(
		'position',
		new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)
	);
	g.setIndex([0, 1, 2, 0, 2, 3]);
	const [from, to] = [new Float32Array(wires.length * 4), new Float32Array(wires.length * 4)];
	wires.forEach(([a, b, thick], i) => {
		from.set([...a, thick], i * 4);
		to.set([...b, thick], i * 4);
	});
	g.setAttribute('from', new InstancedBufferAttribute(from, 4));
	g.setAttribute('to', new InstancedBufferAttribute(to, 4));
	g.instanceCount = wires.length;
	return g;
}

export class Overheads {
	readonly object = new Group();
	private readonly wires: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private readonly masts: InstancedMesh;

	constructor({ masts, wires }: Overhead, skin: Material) {
		this.wires = new Mesh(ribbons(wires), ribbon());
		this.wires.name = 'overhead wires';
		this.wires.frustumCulled = false;
		this.wires.renderOrder = 4;
		this.masts = new InstancedMesh(mastShape().build(), skin, masts.length);
		this.masts.name = 'overhead masts';
		const m = new Matrix4();
		masts.forEach(({ x, y, z }, i) =>
			this.masts.setMatrixAt(i, m.makeRotationY(-TURN).setPosition(x, y, z))
		);
		this.masts.castShadow = this.masts.receiveShadow = true;
		this.masts.computeBoundingSphere();
		this.object.add(this.wires, this.masts);
	}

	update({ sun, air, above }: Frame, pixel: number, near: boolean): void {
		this.wires.visible = near && above < 400;
		const { uniforms } = this.wires.material;
		uniforms.uPixel!.value = pixel;
		uniforms.uLight!.value =
			Math.max(Math.min(sun.altitude / 25, 1), 0) * 0.9 + 0.1 - air.night * 0.08;
	}

	dispose(): void {
		this.wires.geometry.dispose();
		this.wires.material.dispose();
		this.masts.dispose();
		this.masts.geometry.dispose();
	}
}
