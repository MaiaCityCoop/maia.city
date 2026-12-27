// The two materials of the building: one for everything solid, one for wires and nets. Both take
// part in the city's weather and stand in the light of the masts.
import { MeshStandardMaterial, type Texture, Vector2 } from 'three';
import { weathered } from '../../surface';
import { flood, FLOOD_ADD, FLOOD_GLSL } from './flood';
import { KINDS } from './form';
import { SEAT_COLOUR, SEAT_VERTEX, seatShared } from './seats';
import { COLOUR, GLOW, HEAD, ROUGH, VEIL } from './skin.glsl';

/** The light sees how high a face is here and beside: folds of a sheet, chips, grit. */
export const RELIEF = /* glsl */ `
#include <normal_fragment_maps>
{
	float up = highMm * 0.001 * (1.0 - smoothstep(0.01, 0.07, footprint));
	vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
	vec3 a = cross(q1, normal), b = cross(normal, q0);
	float det = dot(q0, a);
	vec3 lean = sign(det) * (dFdx(up) * a + dFdy(up) * b);
	normal = normalize(abs(det) * normal - lean);
}`;

/** Light that stands in glass, chrome and rain: four small suns of the masts. */
const SPARK = /* glsl */ `
#include <lights_fragment_end>
${FLOOD_ADD}`;

/** Flags blow in the wind, nets breathe in it and shake when a ball hits them. */
const SWAY = /* glsl */ `
int sort_ = int(aFace.w + 0.5);
if (sort_ == ${KINDS.indexOf('cloth')}) {
	float t = uTime * (2.2 + 0.5 * length(uWind)) - aFace.x * 3.4 + position.y * 1.3 + position.x;
	float blow = aFace.z * min(0.16 + 0.035 * length(uWind), 0.5);
	transformed.z += sin(t) * blow * 0.55;
	transformed.x += cos(t * 0.71 + 1.0) * blow * 0.35;
	transformed.y -= aFace.z * aFace.z * 0.22 / (1.0 + 0.3 * length(uWind));
} else if (sort_ == ${KINDS.indexOf('net')}) {
	float hit = position.x < 0.0 ? uNets.x : uNets.y;
	float t = uTime * 14.0 + position.z * 2.3 + position.y * 3.1;
	float wave = 0.02 * sin(uTime * 1.3 + position.z * 0.9) + hit * (0.3 + 0.12 * sin(t));
	transformed.x += sign(position.x) * wave * aFace.z;
	transformed.y += 0.5 * hit * aFace.z * 0.12 * sin(t * 0.8);
}`;

export const nets = { uNets: { value: new Vector2() } };
export const print = { uPrint: { value: null as Texture | null } };

/** What the building's own shaders share: where a corner lies in the stadium. */
export function placed(m: MeshStandardMaterial, name: string, relief: boolean, faces = true) {
	const weather = m.onBeforeCompile;
	const key = m.customProgramCacheKey();
	m.onBeforeCompile = (shader, gl) => {
		weather.call(m, shader, gl);
		Object.assign(shader.uniforms, flood, print, nets);
		const attributes =
			'attribute vec4 aFace;\nattribute vec4 aTint;\nvarying vec4 vFace;\nvarying vec4 vTint;\nuniform float uTime;\nuniform vec2 uWind, uNets;';
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>\nvarying vec3 vHere;\n${faces ? attributes : ''}`
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				vHere = position;
				#ifdef USE_INSTANCING
					vHere = (instanceMatrix * vec4(position, 1.0)).xyz;
				#endif
				${faces ? `vFace = aFace;\nvTint = aTint;\n${SWAY}` : ''}`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${FLOOD_GLSL}\nvoid main() {`)
			.replace('#include <lights_fragment_end>', SPARK);
		if (!relief) return;
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', RELIEF)
			.replace(
				'#include <metalnessmap_fragment>',
				'#include <metalnessmap_fragment>\nmetalnessFactor = metal_;'
			);
	};
	m.customProgramCacheKey = () => `stadium ${name} ${key}`;
	return m;
}

export function solid(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.8 }), {
		...{ soak: 0.42, film: 0.13, snow: true },
		...{ head: HEAD, colour: COLOUR, rough: ROUGH, glow: GLOW }
	});
	return placed(m, 'solid', true);
}

export function veil(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.6, transparent: true }), {
		...{ soak: 0, film: 0.4, snow: false },
		...{ head: HEAD, colour: VEIL }
	});
	m.depthWrite = false;
	m.side = 2;
	return placed(m, 'veil', false);
}

/** Shells of the seats: folded or down, bleached or new, told by each seat's own numbers. */
export function shells(near: boolean): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.55 }), {
		...{ soak: 0.12, film: 0.2, snow: true },
		...{ head: `varying vec3 vSeat;\n${HEAD}`, colour: COLOUR + SEAT_COLOUR, rough: ROUGH }
	});
	placed(m, near ? 'seat' : 'seats', near);
	const before = m.onBeforeCompile;
	m.onBeforeCompile = (shader, gl) => {
		before.call(m, shader, gl);
		Object.assign(shader.uniforms, seatShared);
		// Where the real shapes stand, the plain ones make room.
		const side = near ? '>=' : '<';
		const room = `if (distance(instanceMatrix[3].xyz, uSeats.xyz) ${side} uSeats.w) transformed = vec3(0.0);`;
		shader.vertexShader = shader.vertexShader
			.replace('void main() {', `${SEAT_VERTEX}\nvoid main() {\nvSeat = aSeat.xyz;`)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>\ntransformed = seated(position);\n${room}`
			);
	};
	return m;
}
