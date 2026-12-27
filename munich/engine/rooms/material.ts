// What a room is made of. Every surface comes from here, so that the baked light, the sun through
// the windows, the shafts and the reflections reach all of it alike. Weather does not: no rain, no
// snow, no shadow of clouds, which is why these are not weathered().
import {
	Color,
	DoubleSide,
	FrontSide,
	type IUniform,
	MeshPhysicalMaterial,
	ShaderMaterial,
	type Texture
} from 'three';
import type { LampGroup, Room, Surface, V3 } from './contract';
import { PANES, SHAPE, SUN } from './glass.glsl';
import { INDIRECT, LIT, OUTSIDE } from './lit.glsl';
import type { RoomUniforms } from './uniforms';

/** What the light bake wants to know of a material. */
export type Bakes = { albedo: V3; glows?: boolean };

const glassOf = (room: Room) => (room.glass ? `#define ROOM_GLASS\n${room.glass}\n` : '');
const sunCode = (room: Room) => `${SHAPE}${glassOf(room)}${PANES}${SUN}`;

export function surface(room: Room, u: RoomUniforms, reflections: Texture, s: Surface) {
	const material = new MeshPhysicalMaterial({
		color: new Color(...s.colour),
		roughness: s.rough,
		metalness: s.metal ?? 0,
		clearcoat: s.coat ?? 0,
		clearcoatRoughness: s.coat ? 0.08 : 0,
		map: s.map ?? null,
		normalMap: s.normalMap ?? null,
		roughnessMap: s.roughMap ?? null,
		vertexColors: !!s.painted,
		side: s.thin ? DoubleSide : FrontSide,
		envMap: reflections,
		// The haze of the streets stays outside.
		fog: false
	});
	const mean = s.mean ?? [1, 1, 1];
	const albedo = s.colour.map((c, i) => c * mean[i]!) as V3;
	material.userData.bakes = { albedo } satisfies Bakes;
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, u);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;\nuniform mat4 uToRoom;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vec4 roomAt = vec4(transformed, 1.0);
				#ifdef USE_INSTANCING
					roomAt = instanceMatrix * roomAt;
				#endif
				vRoom = (uToRoom * (modelMatrix * roomAt)).xyz;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${LIT}${sunCode(room)}${s.head ?? ''}`)
			.replace('#include <color_fragment>', `#include <color_fragment>\n${s.paint ?? ''}`)
			.replace(
				'#include <roughnessmap_fragment>',
				`#include <roughnessmap_fragment>\n${s.polish ?? ''}`
			)
			.replace('#include <lights_fragment_maps>', INDIRECT)
			.replace(
				'#include <lights_fragment_end>',
				`#include <lights_fragment_end>
				vec3 roomSun = uSunCount > 0 ? sunIn(vRoom + roomNormal * 0.01) : vec3(0.0);
				reflectedLight.directDiffuse *= roomSun;
				reflectedLight.directSpecular *= roomSun;`
			)
			.replace(
				'#include <opaque_fragment>',
				`outgoingLight += shafts(uRoomEye, vRoom);
				#include <opaque_fragment>
				gl_FragColor.a = mix(gl_FragColor.a, 1.0, roomDown);`
			);
	};
	const key = JSON.stringify([room.glass ?? '', s.head, s.paint, s.polish]);
	material.customProgramCacheKey = () => key;
	return material;
}

const glowing = (uniforms: Record<string, IUniform>, vertex: string, fragment: string) =>
	new ShaderMaterial({
		uniforms,
		vertexShader: vertex,
		fragmentShader: fragment,
		toneMapped: false
	});

const PLACE = /* glsl */ `
varying vec3 vRoom;
vec4 roomAt() {
	vec4 at = vec4(position, 1.0);
	#ifdef USE_INSTANCING
		at = instanceMatrix * at;
	#endif
	return at;
}`;

/** Flames and bulbs: the light they send is baked, this is what one sees of them. */
export function glow(room: Room, u: RoomUniforms, group: LampGroup, colour: V3, strong: number) {
	const material = glowing(
		{ ...u, uColour: { value: new Color(...colour).multiplyScalar(strong) } },
		`${PLACE}
		uniform mat4 uToRoom;
		void main() {
			vec4 at = modelMatrix * roomAt();
			vRoom = (uToRoom * at).xyz;
			gl_Position = projectionMatrix * viewMatrix * at;
		}`,
		`${LIT}
		uniform vec3 uColour;
		uniform float ${group === 'candles' ? 'uCandles' : 'uLamps'};
		${sunCode(room)}
		void main() {
			vec4 r, g, b;
			gridAt(vRoom, r, g, b);
			// Switched off, a bulb is a milky glass in the light of the room.
			vec3 light = uColour * ${group === 'candles' ? 'uCandles' : 'uLamps'} + vec3(r.x, g.x, b.x) * 0.7;
			gl_FragColor = vec4(light + shafts(uRoomEye, vRoom), 1.0);
		}`
	);
	material.userData.bakes = { albedo: [0.5, 0.5, 0.5], glows: true } satisfies Bakes;
	return material;
}

/** All panes of a room, and its open doors as long as the city behind them is not drawn. */
export const panes = (room: Room, u: RoomUniforms) =>
	glowing(
		{ ...u },
		`attribute vec2 aPane;
		attribute vec4 aSize, aKind;
		attribute vec3 aTint, aOut;
		varying vec2 vPane;
		varying vec3 vRoom, vTint, vOut;
		flat varying vec4 vSize, vKind;
		uniform mat4 uToRoom;
		void main() {
			vec4 at = modelMatrix * vec4(position, 1.0);
			vPane = aPane;
			vSize = aSize;
			vKind = aKind;
			vTint = aTint;
			vOut = aOut;
			vRoom = (uToRoom * at).xyz;
			gl_Position = projectionMatrix * viewMatrix * at;
		}`,
		`varying vec2 vPane;
		varying vec3 vRoom, vTint, vOut;
		flat varying vec4 vSize, vKind;
		uniform vec3 uRoomEye;
		${sunCode(room)}
		${OUTSIDE}
		void main() {
			vec3 way = normalize(vRoom - uRoomEye);
			// kind, id, lights, veil; an open door has kind -1.
			if (vKind.x < 0.0) { gl_FragColor = vec4(outside(way) + shafts(uRoomEye, vRoom), 1.0); return; }
			float blur = length(fwidth(vPane)) * 0.7;
			vec3 glass = vTint * glassOf(vPane, vSize.xy, vKind.x, vKind.y, blur);
			float open = mullions(vPane.x, vSize.x, vKind.z, blur)
				* smoothstep(0.03, 0.03 + max(blur, 0.004), insideOf(vPane, vSize.xy, vSize.z));
			// Old glass bends what lies behind it into a blur of sky and street.
			vec3 seen = mix(outside(way), outside(vec3(way.x, way.y + 0.25, way.z)), 0.5);
			vec3 caught = uSunLight * max(dot(uSunWay, vOut), 0.0) * (0.02 + vKind.w) * 0.3183;
			gl_FragColor = vec4(glass * open * (seen + caught) + shafts(uRoomEye, vRoom), 1.0);
		}`
	);
