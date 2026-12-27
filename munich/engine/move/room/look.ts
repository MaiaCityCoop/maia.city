// The two materials of a room: one for all that is solid, one for its clear panes. They take part
// in the city's sun and its shadows, and bring their own light for everything else (light.glsl.ts).
import {
	AddEquation,
	CustomBlending,
	DoubleSide,
	OneFactor,
	OneMinusSrcAlphaFactor,
	ShaderMaterial,
	type Texture,
	UniformsLib,
	UniformsUtils,
	Vector2,
	Vector3,
	Vector4,
	ZeroFactor
} from 'three';
import { shared } from '../../surface';
import { sky } from '../../sky/uniforms';
import { ACROSS, FACES, ROOM } from './light.glsl';

const colour = () => ({ value: new Vector3() });
/** What all bodies of the ride have in common: written once a frame by rooms.ts. */
export const roomUniforms = () => ({
	...{ uHighL: colour(), uHighR: colour(), uLowL: colour(), uLowR: colour() },
	...{ uLamp: colour(), uLampSeen: colour(), uSoft: colour() },
	/** How bright a screen is, and the picture with everything written in the room. */
	uGlow: { value: 1 },
	uSheet: { value: null as Texture | null },
	/** Share of the sun that clouds leave, and the time for what blinks. */
	uSunny: { value: 1 }
});
export type RoomUniforms = ReturnType<typeof roomUniforms>;

/** What each body has of its own. */
export const ownUniforms = () => ({
	uRoom: { value: new Vector4(1.08, 1.17, 2.3, 2.5) },
	uSpan: { value: new Vector4(0.35, -4, 4, 0) },
	uDoorAt: { value: new Vector3(99, 99, 99) },
	/** How far the next body and the one behind turn to the left against this one: tangents. */
	uJoint: { value: new Vector3() },
	/** The pavement by the doors, in the body's frame, and how much light falls out there. */
	uGround: { value: new Vector2() }
});
export type OwnUniforms = ReturnType<typeof ownUniforms>;

const VERTEX = /* glsl */ `
attribute vec3 aColour;
attribute vec4 aStuff;
attribute vec2 aHow;
uniform vec4 uSpan;
uniform vec3 uJoint, uLightDir;
uniform vec2 uGround;
varying vec3 vAt, vNormalAt, vSee, vColour, vCity, vViewPosition;
varying vec4 vStuff;
varying vec2 vUv;
flat varying vec3 vSun;
void main() {
	vec3 at = position;
	float leaf = aHow.y, open = uSpan.w;
	if (abs(leaf) > 1.5) {
		// The folds between two bodies: they meet on the plane halfway between the two.
		float far = abs(leaf) - 2.0;
		at.z -= far * at.x * (leaf > 0.0 ? uJoint.x : uJoint.y);
	} else if (leaf != 0.0) {
		at.z += leaf * 0.635 * smoothstep(0.12, 1.0, open);
		at.x += sign(at.x) * 0.078 * smoothstep(0.0, 0.2, open);
	}
	// Light on the pavement; without any the sheet shrinks to nothing.
	if (aStuff.w > 8.5) at = uGround.y > 0.0 ? vec3(at.x, uGround.x + 0.015, at.z) : vec3(0.0);
	vAt = at;
	vNormalAt = normal;
	vColour = aColour;
	vStuff = aStuff;
	vUv = uv;
	vec4 place = modelMatrix * vec4(at, 1.0);
	mat3 turn = mat3(modelMatrix);
	vCity = place.xyz;
	vSee = (cameraPosition - place.xyz) * turn;
	vSun = uLightDir * turn;
	vec4 seen = viewMatrix * place;
	vViewPosition = -seen.xyz;
	gl_Position = projectionMatrix * seen;
}`;

const HEAD = /* glsl */ `
#include <common>
#include <packing>
varying vec3 vAt, vNormalAt, vSee, vColour, vCity, vViewPosition;
varying vec4 vStuff;
varying vec2 vUv;
flat varying vec3 vSun;
uniform mat4 modelMatrix;
uniform float uGlow, uSunny, uNight;
uniform sampler2D uSheet;
uniform vec3 uFill, uLand;
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${ROOM}
${FACES}
/** The sun on a face of the room, if its ray got through a pane and past the houses. */
vec3 sunOn(vec3 p, vec3 n) {
	#if NUM_DIR_LIGHTS > 0
		float facing = dot(n, vSun);
		if (facing <= 0.0) return vec3(0.0);
		vec4 from = sunIn(p, vSun);
		if (from.w <= 0.0) return vec3(0.0);
		float lit = from.w * uSunny;
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
			vec3 out_ = from.xyz + vSun * (0.16 / max(abs(vSun.x), 0.15));
			lit *= sunReaches(directionalShadowMap[0], (modelMatrix * vec4(out_, 1.0)).xyz);
		#endif
		return directionalLights[0].color * RECIPROCAL_PI * facing * lit * 0.8;
	#else
		return vec3(0.0);
	#endif
}
/** The sun on what of the room stands out in the street. */
vec3 sunOutside(vec3 n) {
	#if NUM_DIR_LIGHTS > 0
		float lit = max(dot(n, vSun), 0.0) * uSunny;
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
			if (lit > 0.0) lit *= sunReaches(directionalShadowMap[0], (modelMatrix * vec4(vAt + n * 0.1 + vSun * 0.12, 1.0)).xyz);
		#endif
		return directionalLights[0].color * RECIPROCAL_PI * lit;
	#else
		return vec3(0.0);
	#endif
}
`;

/** A loop or a pole that comes too near dissolves, before it can cut through the eye. */
const YIELDS = /* glsl */ `
	float close = length(vSee);
	if (close < 0.3 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(0.14, 0.3, close)) discard;
`;

const SOLID = /* glsl */ `
${HEAD}
void main() {
	${YIELDS}
	vec3 see = normalize(vSee), n = normalize(vNormalAt);
	if (dot(n, see) < 0.0) n = -n;
	float rough = clamp(vStuff.x, 0.04, 1.0), metal = vStuff.y;
	int glow = int(vStuff.z + 0.5);
	vec3 colour = faceOf(vStuff.w, vColour, vAt, n, rough);
	if (glow == 3) colour = 0.86 * texture2D(uSheet, vUv).rgb;
	vec3 light, seen, way = reflect(-see, n), sun = vec3(0.0);
	if (vStuff.w > 6.5) {
		// The outside of a door leaf stands in the street.
		light = uFill * (0.42 + 0.25 * n.y) + uLand * 0.12;
		sun = sunOutside(n);
		seen = mix(uLowR, uHighR, smoothstep(-0.1, 0.2, way.y));
	} else {
		light = (windowsOn(vAt, n) + lampsOn(vAt, n)) * crowded(vAt, n) + uSoft * (0.85 + 0.15 * n.y) * crowded(vAt, n);
		sun = sunOn(vAt, n);
		seen = roomSeen(vAt, way, rough) * mix(0.55, 1.0, crowded(vAt, n));
	}
	vec3 bare = mix(vec3(0.04), colour, metal);
	float slant = pow(1.0 - max(dot(n, see), 0.0), 5.0);
	vec3 mirrors = bare + (max(vec3(1.0 - rough), bare) - bare) * slant;
	// A dull face mirrors only a blur of the room, which is what its plain light holds already.
	float dull = smoothstep(0.75, 0.2, rough);
	vec3 sum = colour * (1.0 - metal) * (light + sun) + mirrors * mix(light * 0.5, seen, max(dull, metal));
	vec3 half_ = normalize(see + vSun);
	float glint = pow(max(dot(n, half_), 0.0), mix(220.0, 12.0, rough)) * (1.0 - rough);
	sum += sun * glint * mirrors * 6.0;
	float own = 0.72;
	if (glow == 1) { sum = uLampSeen * (0.82 + 0.18 * max(dot(see, n), 0.0)); own = 1.0; }
	if (glow == 2) {
		vec3 shown = texture2D(uSheet, vUv).rgb;
		sum = shown * uGlow + mirrors * seen;
		own = 1.0;
	}
	if (glow == 4) sum += vec3(1.0, 0.05, 0.02) * uGlow * 0.12;
	if (glow == 5) { sum = vec3(0.1, 1.0, 0.25) * uGlow * 0.7 + sum * 0.3; own = 1.0; }
	gl_FragColor = vec4(sum, own);
}`;

const CLEAR = /* glsl */ `
${HEAD}
${ACROSS}
uniform vec2 uGround;
/** What the bright opening of a door throws on the paving before it. */
vec3 shineOn(vec3 p) {
	vec3 off = p.z - uDoorAt;
	vec3 far = abs(off);
	float z = far.x < min(far.y, far.z) ? off.x : far.y < far.z ? off.y : off.z;
	float out_ = max(abs(p.x) - uRoom.x, 0.05), r = sqrt(out_ * out_ + 1.2);
	float a = atan(uSpan.x - p.y, out_), b = atan(uRoom.z - p.y, out_);
	float beside = (atan(0.65 - z, r) + atan(0.65 + z, r)) / 3.1416;
	float ends = smoothstep(3.0, 1.6, abs(p.x) - uRoom.x) * smoothstep(2.2, 1.1, abs(z));
	// The lit lining as a whole, and the lamps themselves, which one sees from there over the sill.
	vec3 light = (uSoft * 1.1 + uLamp * 0.05) * 0.5 * (cos(a) - cos(b)) + lampsOn(p, vec3(0.0, 1.0, 0.0));
	return light * beside * ends * 0.4;
}
void main() {
	if (vStuff.w > 8.5) { gl_FragColor = vec4(shineOn(vAt) * uGround.y, 0.0); return; }
	${YIELDS}
	vec3 see = normalize(vSee), n = normalize(vNormalAt);
	if (dot(n, see) < 0.0) n = -n;
	float slant = pow(1.0 - max(dot(n, see), 0.0), 5.0);
	float mirror = 0.05 + 0.75 * slant;
	bool dark = vColour.r < 0.5;
	bool out_ = abs(vAt.x) > uRoom.x && sign(see.x) == sign(vAt.x) && abs(n.x) > 0.5;
	bool window = vStuff.w > 7.5;
	vec3 way = reflect(-see, n);
	// Where hands push it there are fingers and a dull film; hard lines where rings have scratched.
	vec2 on = abs(n.x) > 0.5 ? vAt.zy : vAt.xy;
	float film = cloud(on * vec2(7.0, 5.0)) * cloud(on * 23.0) * smoothstep(0.3, 0.9, vAt.y - uSpan.x) * smoothstep(1.7, 1.2, vAt.y - uSpan.x);
	vec2 turned = mat2(0.8, 0.6, -0.6, 0.8) * on;
	float line = smoothstep(0.985, 1.0, cloud(vec2(turned.x * 330.0, turned.y * 4.0))) * cloud(on * 3.0);
	vec3 light = windowsOn(vAt, n) + uSoft + sunOn(vAt, abs(vSun.x) > 0.01 ? normalize(vec3(vSun.x, 0.0, vSun.z)) : n) * 0.7;
	if (window && !out_) {
		// Two panes with air between them mirror twice; dust and rain are move/glass.ts.
		float both = 0.04 + 0.96 * slant;
		both = 2.0 * both / (1.0 + both);
		vec3 dull = light * (0.05 * film + 0.12 * line);
		// An eye that is used to the lit room sees less of a dark street, and more of the glass.
		float night = smoothstep(0.25, 0.8, uNight);
		vec3 mirrored = acrossSeen(vAt, way, vSee, night) * both * mix(1.0, 2.2, night);
		gl_FragColor = vec4(mirrored + dull, 0.06 * film + 0.1 * line + (0.22 + 0.5 * both) * night);
		return;
	}
	bool left = vAt.x > 0.0;
	vec3 seen = out_ ? mix(left ? uLowL : uLowR, left ? uHighL : uHighR, smoothstep(-0.1, 0.2, way.y)) : roomSeen(vAt, way, 0.05);
	vec3 sum = seen * mirror * (dark ? 0.7 : 1.0) + light * (0.10 * film + 0.12 * line + 0.004);
	float shut = clamp(mirror * 0.8 + 0.12 * film + 0.1 * line + (dark ? 0.62 : window ? 0.24 : 0.05), 0.0, 1.0);
	if (dark) sum += vColour * light * 0.4;
	gl_FragColor = vec4(sum, shut);
}`;

/** The materials of one body: the numbers of the ride are shared, its measures are its own. */
export function looks(u: RoomUniforms): {
	solid: ShaderMaterial;
	clear: ShaderMaterial;
	own: OwnUniforms;
} {
	const own = ownUniforms();
	const uniforms = {
		...UniformsUtils.clone(UniformsLib.lights),
		...{ ...u, ...own, uLightDir: sky.uLightDir, uFill: sky.uFill, uLand: sky.uLand },
		uNight: shared.uNight
	};
	const both = {
		uniforms,
		vertexShader: VERTEX,
		lights: true,
		toneMapped: false,
		side: DoubleSide
	};
	const solid = new ShaderMaterial({ ...both, fragmentShader: SOLID });
	const clear = new ShaderMaterial({
		...{ ...both, fragmentShader: CLEAR, transparent: true, depthWrite: false },
		...{ blending: CustomBlending, blendEquation: AddEquation },
		...{ blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor },
		// The picture's alpha says how much of the light is direct; glass leaves it as it is.
		...{ blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }
	});
	return { solid, clear, own };
}
