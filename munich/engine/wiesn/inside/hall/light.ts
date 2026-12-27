// The numbers behind light.glsl.ts for one hall, set anew in every frame, and the way a material of
// somebody else (guests, waitresses, glasses) stands in the same light: inHall(material, light).
import {
	Color,
	type DataTexture,
	Matrix4,
	type MeshStandardMaterial,
	Vector3,
	Vector4,
	type WebGLProgramParametersWithUniforms
} from 'three';
import type { Air } from '../../../part';
import type { Sun } from '../../../sun';
import { ceilingAt } from '../hull';
import { fullAt, type Hall, merryAt } from '../plan';
import { HALL_LIGHT } from './light.glsl';

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (from: number, to: number, v: number) => {
	const t = clamp((v - from) / (to - from));
	return t * t * (3 - 2 * t);
};
/** Warm white of the bulbs, as an eye takes it that has got used to it. */
const WARM = [2.62, 2.2, 1.62] as const;

export type HallUniforms = ReturnType<typeof uniformsOf>;

/** What daylight becomes behind the hall's cloth: between white and the colour of the cloth. */
function clothLight({ look }: Hall): Vector3 {
	const [a, b] = look.cloth.map((hex) => new Color(hex));
	// Half of what comes down has gone through the open canvas between the lengths.
	const pale = look.ceiling === 'stars' ? 0.35 : 0.62;
	const c = new Color(1, 0.985, 0.95).lerp(a!.lerp(b!, 0.5), 1 - pale);
	const grey = (c.r + c.g + c.b) / 3;
	const strong = look.ceiling === 'boards' ? 0.55 : look.ceiling === 'stars' ? 0.6 : 1;
	return new Vector3(c.r, c.g, c.b).multiplyScalar(
		(strong * 0.5) / Math.max(grey, 0.2) + strong * 0.5
	);
}

function uniformsOf(h: Hall, map: DataTexture) {
	const { tent, look, doors, band, ribs } = h;
	const small = doors[2]!;
	return {
		uToHall: { value: new Matrix4() },
		uHall: { value: new Vector4(h.half, h.nave, h.edge, tent.deep) },
		uTop: { value: new Vector4(tent.ridge, tent.eaves, ceilingAt(tent, look, 0), tent.wide / 2) },
		uBand: { value: new Vector4(band.z, band.r, band.y, -ribs[1]!) },
		uDoors: { value: new Vector4(small.x, small.wide / 2, small.high, h.room.z0) },
		uCloth: { value: clothLight(h) },
		uWarm: { value: new Vector3(...WARM) },
		uSunHall: { value: new Vector3(0, 1, 0) },
		uSunIn: { value: 0 },
		uHallDay: { value: 1 },
		uHallLamps: { value: 1 },
		uHallGain: { value: 1 },
		uHallHaze: { value: 0.0045 },
		uHallTime: { value: 0 },
		uHallFull: { value: 0 },
		/** 0 to 1: how far the evening has gone, for what is spilt. */
		uHallMerry: { value: 0 },
		tHall: { value: map }
	};
}

/** How far the lamps are up: a glimmer in the forenoon, all of it at dusk, out after closing. */
export const lampsUp = (hour: number, night: number): number =>
	hour < 8.5 ? 0.05 : hour > 23.75 ? 0.25 : 0.42 + 0.58 * Math.max(night, smooth(15.5, 18.5, hour));

export class HallLight {
	readonly uniforms: HallUniforms;
	private readonly back = new Matrix4();
	private readonly sun = new Vector3();

	constructor(hall: Hall, map: DataTexture) {
		this.uniforms = uniformsOf(hall, map);
	}

	/**
	 * Sets the light of this second. `place` brings the hall's metres to the city's, `eye` is the
	 * viewer in the hall's own, `exposure` what the picture will be multiplied with.
	 */
	set(place: Matrix4, eye: Vector3, sun: Sun, air: Air, exposure: number, time: number): void {
		const u = this.uniforms;
		this.back.copy(place).invert();
		u.uToHall.value.copy(this.back);
		const high = sun.altitude;
		const clear = smooth(0.9, 0.35, air.cover) * (1 - air.fog);
		const day = smooth(-5, 22, high) * (0.55 + 0.45 * clear);
		u.uHallDay.value = day;
		u.uHallLamps.value = lampsUp(air.hour, air.night);
		this.sun.set(...sun.dir).transformDirection(this.back);
		u.uSunHall.value.copy(this.sun);
		u.uSunIn.value = 5.5 * clear * smooth(0, 14, high);
		u.uHallHaze.value = 0.0022 + 0.0034 * smooth(13, 20, air.hour);
		u.uHallTime.value = time;
		u.uHallFull.value = fullAt(air.hour);
		u.uHallMerry.value = Math.min(merryAt(air.hour) / 0.6, 1);
		// From the sunny street a hall looks dim and from the dark one it glows; an eye gets used to it
		// on its way through the door.
		const outside = eye.z < 2 ? 1 - smooth(1.5, -7, eye.z) : 1;
		const seen = 1 + (0.75 * (1 - Math.min(day * 4, 1)) - 0.62 * day) * outside;
		// Before a bright ceiling a camera closes its lens a little.
		u.uHallGain.value = (seen * (0.62 - 0.15 * day)) / Math.max(exposure, 0.02);
	}
}

/** Puts a weathered or plain material into the hall's light, over anything done to it before. */
export function inHall(m: MeshStandardMaterial, light: HallLight): MeshStandardMaterial {
	const [before, key] = [m.onBeforeCompile, m.customProgramCacheKey()];
	m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
		before.call(m, shader, renderer);
		Object.assign(shader.uniforms, light.uniforms);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nvarying vec3 vHallAt;\nuniform mat4 uToHall;'
			)
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vec4 hallAt = vec4(transformed, 1.0);
				#ifdef USE_BATCHING
					hallAt = batchingMatrix * hallAt;
				#endif
				#ifdef USE_INSTANCING
					hallAt = instanceMatrix * hallAt;
				#endif
				vHallAt = (uToHall * modelMatrix * hallAt).xyz;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\nvarying vec3 vHallAt;\n${HALL_LIGHT}`)
			.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIT}`)
			.replace('#include <opaque_fragment>', `${OVER}\n#include <opaque_fragment>`);
	};
	m.customProgramCacheKey = () => `${key} in hall`;
	return m;
}

const LIT = /* glsl */ `
	vec3 hallN = normalize(mat3(uToHall) * inverseTransformDirection(normal, viewMatrix));
	vec3 hallEye = (uToHall * vec4(cameraPosition, 1.0)).xyz;
	reflectedLight.directDiffuse = vec3(0.0);
	reflectedLight.directSpecular = vec3(0.0);
	reflectedLight.indirectDiffuse = diffuseColor.rgb * hallShine(vHallAt, hallN);
	vec3 hallRay = normalize(vHallAt - hallEye);
	float hallEdge = 0.04 + 0.96 * pow(1.0 - saturate(-dot(hallRay, hallN)), 5.0);
	reflectedLight.indirectSpecular = hallMirror(vHallAt, reflect(hallRay, hallN), material.roughness)
		* hallEdge * (1.0 - 0.8 * material.roughness);`;
const OVER = /* glsl */ `
	outgoingLight = hallHazed(outgoingLight, vHallAt, (uToHall * vec4(cameraPosition, 1.0)).xyz) * uHallGain;`;
