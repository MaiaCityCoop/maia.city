// What one sees with one's head under: green light from above, brown below, and a storm of white
// bubbles that thins out while one rises. A small ball around the eye, drawn only in that second.
import { BackSide, Mesh, ShaderMaterial, SphereGeometry, type Vector3 } from 'three';
import { sky } from '../../../sky/uniforms';
import { shared } from '../../../surface';

const VERTEX = /* glsl */ `
varying vec3 vWay;
void main() {
	vWay = position;
	gl_Position = projectionMatrix * viewMatrix * vec4(position * 0.6 + cameraPosition, 1.0);
	gl_Position.z = 0.0;
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vWay;
uniform vec3 uLand;
uniform float uTime, uStorm, uShut;
float dice(vec3 p) {
	p = fract(p * vec3(0.1031, 0.1030, 0.0973));
	p += dot(p, p.yzx + 33.33);
	return fract((p.x + p.y) * p.z);
}
float soft(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(mix(dice(i), dice(i + vec3(1, 0, 0)), f.x), mix(dice(i + vec3(0, 1, 0)), dice(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(dice(i + vec3(0, 0, 1)), dice(i + vec3(1, 0, 1)), f.x), mix(dice(i + vec3(0, 1, 1)), dice(i + vec3(1, 1, 1)), f.x), f.y),
		f.z);
}
/** Round bubbles in cells of one size that rush past. */
float bubbles(vec3 way, float size, float rush) {
	vec3 p = way * size + vec3(0.0, -uTime * rush, uTime * rush * 0.6);
	vec3 i = floor(p), f = fract(p) - 0.5;
	float a = dice(i), r = 0.12 + 0.3 * dice(i + 7.0);
	float d = length(f + (vec3(dice(i + 1.0), dice(i + 2.0), dice(i + 3.0)) - 0.5) * 0.5) / r;
	return step(a, 0.75 * uStorm) * (smoothstep(1.0, 0.8, d) * (0.35 + 0.65 * smoothstep(0.45, 0.95, d)));
}
void main() {
	vec3 way = normalize(vWay);
	float up = way.y * 0.5 + 0.5;
	vec3 deep = mix(vec3(0.02, 0.022, 0.01), vec3(0.17, 0.25, 0.11), pow(up, 2.2));
	float cloud = soft(way * 3.0 + vec3(0.0, -uTime * 1.7, uTime)) * 0.6 + soft(way * 7.0 + vec3(uTime, -uTime * 3.1, 0.0)) * 0.4;
	float white = uStorm * smoothstep(0.62 - 0.4 * uStorm, 0.95, cloud);
	white = max(white, 0.8 * max(bubbles(way, 9.0, 5.0), max(bubbles(way.zxy, 19.0, 9.0), bubbles(way.yzx, 37.0, 14.0))));
	vec3 c = mix(deep, vec3(0.5, 0.58, 0.46) * (0.35 + 0.65 * up), white);
	gl_FragColor = vec4(c * uLand, uShut);
}`;

export class Murk {
	readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

	constructor() {
		const material = new ShaderMaterial({
			uniforms: {
				...{ uTime: shared.uTime, uLand: sky.uLand },
				...{ uStorm: { value: 1 }, uShut: { value: 1 } }
			},
			...{ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: BackSide },
			...{ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }
		});
		this.mesh = new Mesh(new SphereGeometry(1, 24, 16), material);
		this.mesh.name = 'surf-murk';
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 50;
		this.mesh.visible = false;
	}

	/** `level` is the water over the eye, or null in the dry; `storm` how white it still is. */
	update(eye: Vector3, level: number | null, storm: number): void {
		const deep = level === null ? -1 : level - eye.y;
		this.mesh.visible = deep > -0.02;
		const { uniforms } = this.mesh.material;
		uniforms.uStorm!.value = storm;
		uniforms.uShut!.value = Math.min(Math.max((deep + 0.02) * 14, 0), 0.97);
	}
	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
