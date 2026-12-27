// The light on people below the streets. Their own material counts on the sun, the sky and the
// street's lamps; here it takes the baked light of the station, or the lamps of the carriage.
import type { MeshStandardMaterial } from 'three';
import { also } from '../../lake/seehaus/skins';
import { COMBED, NEEDS } from '../../move/crew/combed.glsl';
import { LIT } from '../../rooms/lit.glsl';
import type { DarkUniforms } from '../dark';
import { ROOF_GLSL } from '../roof';

const TOTAL = 'vec3 totalDiffuse =';
/** What only people have, who share this light with bags, prams and bicycles. */
const THIN = /* glsl */ `
	float beard = beardHere();
	diffuseColor.rgb = thinnedOut(diffuseColor.rgb, beard);
	normal = normalize(mix(normal, nonPerturbedNormal, 0.6 * smoothstep(0.0, 0.5, beard)));`;
const GLEAM = /* glsl */ `
	if (max(hairy, fleshy) > 0.02) {
		// Lamps hang in rows along the ceiling, on both sides of whoever stands or sits there.
		vec3 strand = (vec4(strandHere(normal), 0.0) * viewMatrix).xyz;
		vec3 seen = (vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz;
		vec3 sum = vec3(0.0);
		for (int i = 0; i < 4; i++) {
			vec2 to = vec2(i < 2 ? 0.55 : -0.55, i % 2 == 0 ? 0.55 : -0.55);
			sum += gleam(strand, round, seen, normalize(vec3(to.x, 1.0, to.y)), diffuseColor.rgb);
		}
		reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1.0 - hairy) + 0.5 * lamp * sum;
	}`;
/** `lamp` is the light over pi on this place, `own` the share ambient occlusion keeps away from. */
const lit = (lamp: string, people: boolean) => /* glsl */ `{
	${people ? THIN : ''}
	vec3 round = (vec4(normal, 0.0) * viewMatrix).xyz;
	vec3 lamp;
	float own;
	${lamp}
	${people ? 'lamp *= openHere(round) * darkGives(diffuseColor.rgb);' : ''}
	// Cloth has a little shine where one looks along it.
	float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
	reflectedLight.directDiffuse = lamp * diffuseColor.rgb * own;
	reflectedLight.indirectDiffuse = lamp * diffuseColor.rgb * (1.0 - own);
	reflectedLight.directSpecular = vec3(0.0);
	reflectedLight.indirectSpecular = lamp * (0.012 + 0.05 * rim);
	${people ? GLEAM : ''}
}
${TOTAL}`;

function relit(m: MeshStandardMaterial, dark: DarkUniforms, name: string, lamp: string): void {
	also(m, name, (shader) => {
		const { uToRoom, uTurnRoom, uRoomEye, uGridMin, uGridSize, uMirrorAt, uLux } = dark;
		const { uRoomLow, uRoomHigh, tRoomLight, uCell, uRoofed, uMirrorKey, uMirrored, uRoofTint } =
			dark;
		const { uStreet } = dark;
		Object.assign(shader.uniforms, {
			uToRoom,
			uTurnRoom,
			uRoomEye,
			uGridMin,
			uGridSize,
			uMirrorAt
		});
		Object.assign(shader.uniforms, { uRoomLow, uRoomHigh, tRoomLight, uCell, uRoofed, uLux });
		Object.assign(shader.uniforms, { uMirrorKey, uMirrored, uRoofTint, uStreet });
		if (!shader.fragmentShader.includes(TOTAL)) throw new Error('three has changed its lights');
		const people = NEEDS.every((need) => shader.fragmentShader.includes(need));
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;\nuniform mat4 uToRoom;')
			.replace(
				'#include <project_vertex>',
				'#include <project_vertex>\nvRoom = (uToRoom * modelMatrix * vec4(transformed, 1.0)).xyz;'
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\nuniform float uLux;\n${LIT}${ROOF_GLSL}`)
			.replace('void main() {', `${people ? COMBED : ''}\nvoid main() {`)
			.replace(TOTAL, lit(lamp, people));
	});
}

/** People on a floor of the station the eye is in. */
export const inStation = (m: MeshStandardMaterial, dark: DarkUniforms): void =>
	relit(
		m,
		dark,
		'in a station',
		'own = 0.0; lamp = lightAt(vRoom, normalize(uTurnRoom * round)) * roofBack(vRoom.y, round.y);'
	);

/** People in a carriage: the two rows of lamps of dark.glsl.ts, and white walls around. */
export const inCarriage = (m: MeshStandardMaterial, dark: DarkUniforms): void =>
	relit(
		m,
		dark,
		'in a carriage',
		`own = 0.72;
		lamp = vec3(1.0, 0.965, 0.9) * uLux * (118.0 + 48.0 * round.y) * mix(roofBack(vRoom.y, round.y), vec3(1.0), own);`
	);
