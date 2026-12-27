// The light on people in a tram or a bus: the very same sums that light the walls and the seats
// around them (room/light.glsl.ts), asked at a face or a sleeve instead of at a panel. So a cheek
// is as bright as the window beside it makes it, and by night the lamps find the hair first.
import type { MeshStandardMaterial } from 'three';
import { also } from '../../lake/seehaus/skins';
import { sky } from '../../sky/uniforms';
import { ROOM } from '../room/light.glsl';
import type { OwnUniforms, RoomUniforms } from '../room/look';
import { COMBED } from './combed.glsl';

const TOTAL = 'vec3 totalDiffuse =';

/** The share ambient occlusion keeps away from, as in the room itself. */
const OWN = 0.72;

const HEAD = /* glsl */ `
varying vec3 vCabin;
flat varying mat3 vTurnCabin;
flat varying vec3 vSunCabin;
uniform mat4 modelMatrix;
uniform float uSunny;
${ROOM}
${COMBED}
/** The windows of both sides and the lamps as hair and skin throw them back. */
vec3 gleamIn(vec3 at, vec3 round, vec3 strand, vec3 seen, vec3 c) {
	vec3 sum = vec3(0.0), lamps = 0.5 * lampsOn(at, vec3(0.0, 1.0, 0.0));
	for (int i = 0; i < 2; i++) {
		float s = i == 0 ? 1.0 : -1.0;
		// A window is as long as the car: its light comes from ahead and from behind as well.
		vec3 pane = 0.5 * windowsOn(at, normalize(vec3(s, 0.25, 0.0)));
		sum += pane * gleam(strand, round, seen, normalize(vec3(s, 0.3, 0.6)), c);
		sum += pane * gleam(strand, round, seen, normalize(vec3(s, 0.3, -0.6)), c);
		sum += lamps * gleam(strand, round, seen, normalize(vec3(-at.x, 1.0, 0.7 * s)), c);
	}
	return sum;
}
/** The sun on a sleeve, if its ray got through a pane and past the houses. */
vec3 sunAboard(vec3 p, vec3 n) {
	#if NUM_DIR_LIGHTS > 0
		// Cloth and skin let a little round the edge.
		float facing = clamp((dot(n, vSunCabin) + 0.12) / 1.12, 0.0, 1.0);
		vec4 from = sunIn(p, vSunCabin);
		float lit = facing * from.w * uSunny;
		if (lit <= 0.0) return vec3(0.0);
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
			vec3 before = from.xyz + vSunCabin * (0.16 / max(abs(vSunCabin.x), 0.15));
			lit *= sunReaches(directionalShadowMap[0], (modelMatrix * vec4(before, 1.0)).xyz);
		#endif
		return directionalLights[0].color * RECIPROCAL_PI * lit * 0.8;
	#else
		return vec3(0.0);
	#endif
}`;

const LIGHT = /* glsl */ `{
	// Whoever has got off stands in the light of the street; on the sill the one goes into the other.
	float aboard = 1.0 - smoothstep(uRoom.x - 0.1, uRoom.x + 0.3, abs(vCabin.x));
	if (aboard > 0.0) {
		float beard = beardHere();
		diffuseColor.rgb = thinnedOut(diffuseColor.rgb, beard);
		normal = normalize(mix(normal, nonPerturbedNormal, 0.6 * smoothstep(0.0, 0.5, beard)));
		vec3 round = normalize((vec4(normal, 0.0) * viewMatrix).xyz * vTurnCabin);
		vec3 at = vec3(clamp(vCabin.x, -uRoom.x, uRoom.x), vCabin.yz);
		vec3 soft = (windowsOn(at, round) + lampsOn(at, round)) * crowded(at, round)
			+ uSoft * (0.85 + 0.15 * round.y) * crowded(at, round);
		soft *= openHere(round) * darkGives(diffuseColor.rgb);
		vec3 sun = sunAboard(vCabin, round);
		// Cloth has a little shine where one looks along it.
		float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
		vec3 direct = (soft * ${OWN} + sun) * diffuseColor.rgb;
		reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, direct, aboard);
		vec3 around = soft * ${(1 - OWN).toFixed(2)} * diffuseColor.rgb;
		reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, around, aboard);
		reflectedLight.directSpecular *= 1.0 - aboard;
		vec3 shine = soft * (0.012 + 0.05 * rim);
		if (max(hairy, fleshy) > 0.02) {
			vec3 strand = (vec4(strandHere(normal), 0.0) * viewMatrix).xyz * vTurnCabin;
			vec3 seen = (vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz * vTurnCabin;
			shine = mix(shine, vec3(0.0), hairy) + gleamIn(at, round, strand, seen, diffuseColor.rgb);
		}
		reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, shine, aboard);
	}
}
${TOTAL}`;

/** People in a body of a tram or a bus; `own` are the measures of that body. */
export const inSaloon = (m: MeshStandardMaterial, u: RoomUniforms, own: OwnUniforms): void => {
	also(m, 'in a saloon', (shader) => {
		if (!shader.fragmentShader.includes(TOTAL)) throw new Error('three has changed its lights');
		const { uRoom, uSpan, uDoorAt } = own;
		const { uHighL, uHighR, uLowL, uLowR, uLamp, uLampSeen, uSoft, uSunny } = u;
		const { uLightDir } = sky;
		Object.assign(shader.uniforms, { uRoom, uSpan, uDoorAt, uLightDir });
		Object.assign(shader.uniforms, { uHighL, uHighR, uLowL, uLowR });
		Object.assign(shader.uniforms, { uLamp, uLampSeen, uSoft, uSunny });
		const says = `varying vec3 vCabin;
			flat varying mat3 vTurnCabin;
			flat varying vec3 vSunCabin;
			${shader.vertexShader.includes('uniform vec3 uLightDir') ? '' : 'uniform vec3 uLightDir;'}`;
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${says}`)
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vCabin = transformed;
				vTurnCabin = mat3(modelMatrix);
				vSunCabin = uLightDir * vTurnCabin;`
			);
		shader.fragmentShader = shader.fragmentShader
			// After three's lights and shadows, which it asks.
			.replace('void main() {', `${HEAD}\nvoid main() {`)
			.replace(TOTAL, LIGHT);
	});
};
