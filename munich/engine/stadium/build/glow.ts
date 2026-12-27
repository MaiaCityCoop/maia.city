// The shine round the four walls of lamps, as an eye and damp air make it: small and star-like on a
// clear night, a wide pale ball in rain and fog, with the light standing under it like a tent.
import {
	AddEquation,
	CustomBlending,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	OneFactor,
	ShaderMaterial
} from 'three';
import type { Look } from '../hooks';
import { MASTS } from '../plan/things';
import { flood } from './flood';
import { headOf } from './masts';

export class Glow {
	readonly mesh: Mesh;
	private readonly damp = { value: 0 };

	constructor() {
		const shape = new InstancedBufferGeometry();
		shape.setIndex([0, 1, 3, 0, 3, 2]);
		const heads = MASTS.map(headOf);
		const rows = (v: number[]) => new InstancedBufferAttribute(new Float32Array(v), 3);
		shape.setAttribute('at', rows(heads.flatMap((h) => h.at)));
		shape.setAttribute('look', rows(heads.flatMap((h) => h.look)));
		shape.instanceCount = 4;
		shape.setDrawRange(0, 6);
		const material = new ShaderMaterial({
			uniforms: { uFlood: flood.uFlood, uDamp: this.damp },
			vertexShader: /* glsl */ `
				attribute vec3 at, look;
				uniform float uFlood, uDamp;
				varying vec2 vAt;
				varying float vFront, vFar;
				void main() {
					vAt = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2)) * 2.0 - 1.0;
					vec4 seen = modelViewMatrix * vec4(at + look * 0.6, 1.0);
					vec3 way = normalize((modelViewMatrix * vec4(look, 0.0)).xyz);
					vFront = max(dot(way, normalize(-seen.xyz)), 0.0);
					vFar = -seen.z;
					float size = mix(15.0, 44.0, uDamp) * step(0.01, uFlood);
					seen.xy += vAt * size;
					seen.z += 1.5;
					gl_Position = projectionMatrix * seen;
				}`,
			fragmentShader: /* glsl */ `
				uniform float uFlood, uDamp;
				varying vec2 vAt;
				varying float vFront, vFar;
				void main() {
					float d = length(vAt);
					if (d > 1.0) discard;
					float edge = (1.0 - d) * (1.0 - d);
					// Water in the air sends light every way, a clear night only into the lens.
					float core = exp(-d * mix(26.0, 15.0, uDamp)) * (0.15 + 1.6 * vFront);
					float veil = edge * (0.012 + 0.1 * uDamp) * (0.4 + 0.8 * vFront);
					float rays = pow(abs(cos(atan(vAt.y, vAt.x) * 3.0 + 0.4)), 60.0) * exp(-d * 7.0) * 0.16 * vFront * (1.0 - uDamp);
					vec3 light = vec3(0.93, 0.98, 1.04) * (core * 2.6 + veil * 2.2 + rays * edge);
					gl_FragColor = vec4(light * uFlood, 0.0);
				}`,
			blending: CustomBlending,
			blendEquation: AddEquation,
			blendSrc: OneFactor,
			blendDst: OneFactor,
			depthWrite: false,
			transparent: true
		});
		this.mesh = new Mesh(shape, material);
		this.mesh.name = 'shine of the masts';
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 6;
	}

	update({ frame: { air }, flood: lit }: Look): void {
		this.mesh.visible = lit > 0.01;
		this.damp.value = Math.min(air.fog * 1.1 + air.rain * 0.55 + air.snowfall * 0.5, 1);
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as ShaderMaterial).dispose();
	}
}
