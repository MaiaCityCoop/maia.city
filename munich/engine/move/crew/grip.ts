// A hand that closes round a bar. The people's hands hang half open, which is right for whoever
// walks; at a pole, or at a wheel, the fingers have to go round. They are rolled up on the bar in
// the vertex shader, joint or no joint, so a plain hand further off does the same.
import type { MeshStandardMaterial } from 'three';
import { also } from '../../lake/seehaus/skins';
import { B, JOINT } from '../../people/motion/bones';
import { hold } from '../../people/motion/clips';
import type { V3 } from '../../people/models/shape';

/** Of a hanging right hand: how far out its fingers are, and at which height the knuckles are. */
const [OUT, KNUCKLE] = [0.19, 0.814];
/** From the middle of the bar to that of the fingers. */
const ROLL = 0.031;

/** The middle of the bar in a hanging hand; the bar goes along z there. */
export const barIn = (right: boolean): V3 => [(right ? 1 : -1) * (OUT - ROLL), KNUCKLE, -0.004];

/** Those that hold a bar, as the numbers the people's code knows them by. */
const HOLDS = [hold('strap') + 1, hold('wheels') + 1] as const;

/** Where the people's code turns to the bones, and what comes before it. */
export const BONES_AT = 'mat4 m = boneOf(p, first);';
export const BODY_AT = 'void bodyAt(Person p,';

const PROJECTED = '#include <project_vertex>';

/** Of a shoulder, from the middle of the body. */
const SIDE = JOINT.upperR[0];
/** Metres over the floor of a hand at a pole, for a body of plain size. */
export const HELD_UP = 1.52;
/** Where the people's code bends old backs, which would take the hand off the pole. */
export const LEAN_AT = 'lean(build, p.holds, place, normal);';

const GRIP = /* glsl */ `
/** How far a hand on a pole has to come back to it, from where a bent back and the weight that goes
 * from one leg to the other take it: the body sways, the hand does not. */
vec3 comesBack = vec3(0.0);
void gripBar(Build b, Person p, int bone, inout vec3 rest, inout vec3 way) {
	comesBack = vec3(0.0);
	if (bone < ${B.upperL} || bone > ${B.handR}) return;
	bool right = bone >= ${B.upperR};
	int own = right ? p.holds % 16 : p.holds / 16;
	if (own != ${HOLDS[0]} && own != ${HOLDS[1]}) return;
	float side = right ? 1.0 : -1.0;
	// The bar stands where it stands. An arm that starts at broader shoulders leans in to it.
	float thick = mix(1.0, b.girth, 0.8), bar = ${(OUT - ROLL).toFixed(3)};
	float beside = ${SIDE} * b.girth * (1.0 + b.shoulders) + (bar - ${SIDE}) * thick - bar;
	float along = clamp((1.4 - rest.y) / 0.5, 0.0, 1.0);
	rest.x -= side * beside * along;
	if (own == ${HOLDS[0]}) {
		vec4 held = rowBone(int(HOLDS[own - 1].x), bone < ${B.upperR} ? ${B.handL} : ${B.handR})
			* vec4(side * bar, ${KNUCKLE}, -0.004, 1.0);
		vec3 clip = CLIPS[p.clip];
		comesBack = (rowBone(int(clip.x), ${B.chest}) * held - moving(clip, p.phase, ${B.chest}) * held).xyz * along;
		float t = ${((HELD_UP - 0.98) / 0.75).toFixed(3)};
		comesBack.z += b.stoop * t * t * along;
	}
	float down = ${KNUCKLE} - rest.y;
	if (down <= 0.0 || (bone != ${B.handL} && bone != ${B.handR})) return;
	// Off the line that runs along the middle of the fingers, which are a little bent already.
	float off = bar + (side * rest.x - bar) / thick - (${OUT.toFixed(3)} - 0.03 * down - 3.56 * down * down);
	float a = down / ${ROLL};
	float r = ${ROLL} + max(off, -0.0105);
	rest.x = side * (bar + cos(a) * r);
	rest.y = ${KNUCKLE} - sin(a) * r;
	vec2 flat_ = vec2(side * way.x, -way.y);
	way.x = side * (flat_.x * cos(a) - flat_.y * sin(a));
	way.y = -(flat_.x * sin(a) + flat_.y * cos(a));
}
`;

/** Hands that hold on to something close round it. */
export const gripping = (material: MeshStandardMaterial): void => {
	also(material, 'grips', (shader) => {
		for (const place of [BODY_AT, BONES_AT, LEAN_AT])
			if (!shader.vertexShader.includes(place)) throw new Error(`people have no ${place}`);
		shader.vertexShader = shader.vertexShader
			.replace(BODY_AT, `${GRIP}${BODY_AT}`)
			.replace(BONES_AT, `gripBar(build, p, first, rest, way);\n\t${BONES_AT}`)
			.replace(LEAN_AT, `{ ${LEAN_AT} place += comesBack; }`);
	});
};

/** Metres long hair is drawn nearer than it lies: a raised arm or broad shoulders would come
 * through it and tear it to patches. */
const OVER = 0.028;
/** Hair on the shoulders lies on the cloth, not in it. */
export const hairOnTop = (material: MeshStandardMaterial): void => {
	also(material, 'hair on top', (shader) => {
		shader.vertexShader = shader.vertexShader.replace(
			PROJECTED,
			`${PROJECTED}
			if (vPaint > 0.9 && vPaint < 1.9 && vRest.y < 1.58) {
				float nearer = ${OVER} * smoothstep(1.58, 1.5, vRest.y) / max(length(mvPosition.xyz), 0.15);
				vec4 over = projectionMatrix * vec4(mvPosition.xyz * (1.0 - nearer), 1.0);
				gl_Position.z = over.z / over.w * gl_Position.w;
			}`
		);
	});
};
