// The one material of a hall. Whatever stands in it is lit by light.glsl.ts and by nothing else, so
// neither the street's sun nor the sky can leak in through a wall.
import { Color, DoubleSide, ShaderMaterial, type Texture } from 'three';
import type { Hall } from '../plan';
import { STUFF } from './clay';
import type { HallLight } from './light';
import { HALL_LIGHT } from './light.glsl';
import { STUFFS, TOOLS } from './stuffs.glsl';

const PATTERNS = { strips: 0, rauten: 1, clouds: 2, stars: 3, boards: 0 } as const;

const VERTEX = /* glsl */ `
#include <common>
#include <batching_pars_vertex>
attribute vec4 paint;
uniform float uHallTime;
varying vec3 vHall, vTurn, vTint;
varying vec2 vUv;
varying vec4 vPaint;
varying float vGrown;
void main() {
	#include <batching_vertex>
	vec3 at = position, way = normal;
	int stuff = int(paint.a * 255.0 + 0.5);
	vGrown = 1.0;
	vTint = vec3(1.0);
	#ifdef USE_BATCHING
		mat4 stood = batchingMatrix;
		vec4 dye = getBatchingColor(getIndirectIndex(gl_DrawID));
		vTint = dye.rgb;
	#else
		mat4 stood = mat4(1.0);
	#endif
	if (stuff == ${STUFF.roast}) {
		// Chickens on their spits: a turn in seven seconds, every spit a little on.
		float a = uHallTime * 0.8976 + vTint.b * 40.0;
		mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
		at.yz = turn * at.yz;
		way.yz = turn * way.yz;
		vTint = vec3(1.0);
	}
	vec4 here = stood * vec4(at, 1.0);
	vTurn = mat3(stood) * way;
	vec4 seen = modelViewMatrix * here;
	if (stuff == ${STUFF.bulbs}) {
		// A bulb far away is never smaller than a pixel, and gives as much less light.
		float grow = max(-seen.z * 0.0011 - 0.028, 0.0);
		here.xyz += normalize(vTurn) * grow;
		vGrown = 0.35 + 0.65 * pow(0.028 / (0.028 + grow), 1.4);
		seen = modelViewMatrix * here;
	}
	if (stuff == ${STUFF.ribbon}) {
		here.x += 0.03 * sin(uHallTime * 0.7854 + here.z * 1.7) * min(uv.y, 2.0);
		seen = modelViewMatrix * here;
	}
	vHall = here.xyz;
	vUv = uv;
	vPaint = paint;
	gl_Position = projectionMatrix * seen;
}`;

const FRAGMENT = /* glsl */ `
#include <common>
varying vec3 vHall, vTurn, vTint;
varying vec2 vUv;
varying vec4 vPaint;
varying float vGrown;
${HALL_LIGHT}
${TOOLS}
void main() {
	int stuff = int(vPaint.a * 255.0 + 0.5);
	vec3 p = vHall;
	vec3 eye = (uToHall * vec4(cameraPosition, 1.0)).xyz;
	vec3 v = normalize(eye - p);
	vec3 n = normalize(vTurn);
	if (dot(n, v) < 0.0) n = -n;
	vec2 uv = vUv;
	vec2 wide = fwidth(uv);
	float px = max(wide.x, wide.y);
	vec3 paint = vPaint.rgb * vPaint.rgb;
	vec3 hue = paint * vTint;
	float tintSeed = fract(vTint.r * 7.31 + vTint.g * 3.77), grown = vGrown;
	float rough = 0.5, shiny = 0.5, shade = 1.0, metal = 0.0;
	vec3 glow = vec3(0.0), bump = vec3(0.0);
	${STUFFS}
	n = normalize(n + bump);
	vec3 col = hue * hallShine(p, n) * shade * (1.0 - 0.85 * metal);
	if (shiny > 0.2) {
		vec3 r = reflect(-v, n);
		float edge = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0) * (1.0 - rough * 0.8);
		vec3 mirror = hallMirror(p, r, rough * rough) * min(shade + 0.2, 1.0);
		col += metal > 0.5 ? mirror * hue : mirror * edge * shiny;
	}
	col += glow;
	col = hallHazed(col, p, eye) * uHallGain;
	float sum = col.r + col.g + col.b;
	if (isnan(sum) || isinf(sum)) col = vec3(0.0);
	// The picture's alpha says that all of this came straight from lamps: the sky has no part in it.
	gl_FragColor = vec4(min(col, vec3(60.0)), 1.0);
}`;

export function hallSkin(h: Hall, light: HallLight, signs: Texture | null): ShaderMaterial {
	const own = (hex: number) => new Color(hex);
	const m = new ShaderMaterial({
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		side: DoubleSide,
		uniforms: {
			...light.uniforms,
			tSigns: { value: signs },
			uClothA: { value: own(h.look.cloth[0]) },
			uClothB: { value: own(h.look.cloth[1]) },
			uPaintOwn: { value: own(h.look.paint) },
			uPattern: { value: PATTERNS[h.look.ceiling] }
		}
	});
	m.name = 'hall';
	return m;
}
