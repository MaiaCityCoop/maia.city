// How the world under water is painted: the bed and its stones in the wandering light that waves
// gather into nets, the surface from below, bubbles, and the specks that hang in every river.
import { SKY_GLSL } from '../../../sky/skymap';
import { PEBBLES } from '../../../water/pictures';

const LIGHT = /* glsl */ `
uniform sampler2D tRipple;
uniform vec3 uLightDir, uShine, uLand;
uniform float uTime, uLevel;
/** How far a place is from the border between cells that wander: nought right on it. */
float border(vec2 p, float t) {
	vec2 i = floor(p), f = fract(p);
	float near = 8.0, next = 8.0;
	for (int y = -1; y <= 1; y++)
		for (int x = -1; x <= 1; x++) {
			vec2 g = vec2(x, y);
			vec2 o = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5453);
			float d = length(g + 0.5 + 0.4 * sin(t + 6.2831 * o) - f);
			if (d < near) { next = near; near = d; } else if (d < next) next = d;
		}
	return next - near;
}
/** Light that the waves gather into nets of bright lines; the deeper, the wider and the softer. */
float nets(vec2 at, float deep) {
	vec2 p = at + uLightDir.xz / max(uLightDir.y, 0.35) * deep * 0.7;
	p += (texture2D(tRipple, p / 2.3 + uTime * vec2(0.02, 0.013)).rg - 0.502) * 0.5;
	float wide = 0.7 + deep * 0.3;
	float sharp = mix(11.0, 4.5, clamp(deep / 4.0, 0.0, 1.0));
	float a = exp(-sharp * border(p / (0.36 * wide), uTime * 1.3));
	float b = exp(-sharp * border(p.yx / (0.55 * wide) + 7.3, uTime * 0.9));
	return (a * a + b * b + 1.6 * a * b) * 1.15;
}
/** The light on a stone at some depth, over pi. */
vec3 lightAt(vec3 at, vec3 up) {
	float deep = max(uLevel - at.y, 0.0);
	// The sun's ray stands steeper under water than above it.
	vec3 sun = normalize(vec3(uLightDir.x * 0.75, sqrt(1.0 - 0.5625 * (1.0 - uLightDir.y * uLightDir.y)), uLightDir.z * 0.75));
	vec3 direct = uShine * 2.0 / 3.14159 * max(uLightDir.y, 0.0);
	vec3 around = max(uLand - direct, uLand * 0.12);
	float gathers = mix(1.0, 0.42 + nets(at.xz, deep), smoothstep(0.05, 0.3, deep));
	vec3 lost = exp(-vec3(0.3, 0.15, 0.2) * deep);
	return (direct * max(dot(up, sun), 0.0) / max(sun.y, 0.4) * gathers + around * (0.55 + 0.45 * up.y)) * lost;
}`;

export const BED = {
	vertexShader: /* glsl */ `
	varying vec3 vAt;
	varying vec3 vUp;
	void main() {
		vAt = (modelMatrix * vec4(position, 1.0)).xyz;
		vUp = normal;
		gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
	}`,
	fragmentShader: /* glsl */ `
	varying vec3 vAt;
	varying vec3 vUp;
	uniform sampler2D tPebble, tPebbleShape;
	uniform float uMud;
	${LIGHT}
	void main() {
		vec2 at = vAt.xz / ${PEBBLES.toFixed(2)};
		vec2 other = mat2(0.8, -0.6, 0.6, 0.8) * at * 0.43 + 0.3;
		float patchy = texture2D(tRipple, vAt.xz / 17.0).b * 2.0 - 0.5;
		float coarse = smoothstep(0.35, 0.65, patchy);
		vec3 stones = mix(texture2D(tPebble, at).rgb, texture2D(tPebble, other).rgb, coarse);
		vec3 shape = mix(texture2D(tPebbleShape, at).rgb, texture2D(tPebbleShape, other).rgb, coarse);
		vec2 lean = (shape.rg - 0.502) * 3.4;
		vec3 up = normalize(normalize(vUp) + vec3(-lean.x, 0.0, -lean.y));
		// A thin brown-green coat grows on stones that never dry; the sides of a stone keep more of it.
		float coat = 0.35 + 0.5 * smoothstep(0.2, 0.8, texture2D(tRipple, vAt.xz / 5.3 + 0.2).b);
		vec3 colour = stones * mix(vec3(0.82), vec3(0.6, 0.6, 0.4), coat);
		colour = mix(colour, vec3(0.13, 0.12, 0.07) * (0.7 + 0.6 * patchy), uMud * 0.85);
		gl_FragColor = vec4(colour * lightAt(vAt, up) * (0.5 + 0.5 * smoothstep(0.02, 0.3, shape.b)), 1.0);
	}`
};

export const ROCK = {
	vertexShader: /* glsl */ `
	varying vec3 vAt;
	varying vec3 vUp;
	varying float vKind;
	void main() {
		vec4 at = instanceMatrix * vec4(position, 1.0);
		vAt = (modelMatrix * at).xyz;
		vUp = normalize(mat3(instanceMatrix) * normal);
		vKind = fract(instanceMatrix[3].x * 7.3 + instanceMatrix[3].z * 3.1);
		gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
	}`,
	fragmentShader: /* glsl */ `
	varying vec3 vAt;
	varying vec3 vUp;
	varying float vKind;
	${LIGHT}
	void main() {
		vec3 up = normalize(vUp);
		vec3 colour = mix(vec3(0.42, 0.4, 0.34), vec3(0.24, 0.235, 0.215), smoothstep(0.2, 0.9, vKind));
		colour = mix(colour, vec3(0.3, 0.2, 0.15), step(0.94, vKind));
		float grain = texture2D(tRipple, vAt.xz * 1.7 + vAt.y).b;
		float coat = smoothstep(-0.2, 0.9, up.y) * 0.55;
		colour *= mix(vec3(1.0), vec3(0.62, 0.64, 0.42), coat) * (0.72 + 0.55 * grain);
		gl_FragColor = vec4(colour * lightAt(vAt, up), 1.0);
	}`
};

/** The surface from below: a round window of sky, and around it a mirror of the dark bed. */
export const ROOF = {
	vertexShader: /* glsl */ `
	varying vec3 vAt;
	void main() {
		vAt = (modelMatrix * vec4(position, 1.0)).xyz;
		gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
	}`,
	fragmentShader: /* glsl */ `
	varying vec3 vAt;
	uniform vec2 uRun;
	uniform vec3 uOwnLight;
	${SKY_GLSL}
	${LIGHT}
	void main() {
		vec3 ray = normalize(vAt - cameraPosition);
		vec2 at = vAt.xz - uRun;
		vec2 a = texture2D(tRipple, at / 2.3 + uTime * vec2(0.03, 0.02)).rg - 0.502;
		vec2 b = texture2D(tRipple, at.yx / 0.83 - uTime * vec2(0.05, 0.03)).rg - 0.502;
		vec2 c = texture2D(tRipple, at / 7.1 + uTime * vec2(-0.02, 0.016)).rg - 0.502;
		float calm = smoothstep(16.0, 3.0, distance(vAt, cameraPosition));
		vec2 lean = (a * 0.42 + b * 0.2 * calm + c * 0.4);
		vec3 down = normalize(vec3(lean.x, -1.0, lean.y));
		float c0 = max(-dot(ray, down), 0.0);
		float k = 1.0 - 1.777 * (1.0 - c0 * c0);
		vec3 mirror = reflect(ray, down);
		// What the mirror shows is the bed some metres off, already half lost in the water.
		vec3 bed = uOwnLight * (0.34 + 0.2 * max(-mirror.y, 0.0)) + uLand * vec3(0.05, 0.065, 0.045) * nets(vAt.xz + mirror.xz * 2.0, 1.5);
		vec3 colour = bed;
		if (k > 0.0) {
			vec3 out_ = normalize(1.333 * ray + (1.333 * c0 - sqrt(k)) * down);
			float c1 = sqrt(k);
			float f = pow((1.333 * c0 - c1) / (1.333 * c0 + c1), 2.0) * 0.5 + pow((c0 - 1.333 * c1) / (c0 + 1.333 * c1), 2.0) * 0.5;
			vec3 above = skyAt(normalize(vec3(out_.x, max(out_.y, 0.02), out_.z)), 0.6);
			// Light that goes into water is pressed together: the window is brighter than the sky.
			above = above * 1.78 + uLand * 0.12;
			above += uShine * 60.0 * pow(max(dot(out_, uLightDir), 0.0), 900.0);
			// Low over the water stand the trees and the walls of the banks.
			float bank = smoothstep(0.42, 0.24, out_.y + 0.06 * sin(atan(out_.z, out_.x) * 23.0));
			above = mix(above, uLand * vec3(0.06, 0.085, 0.035), bank * 0.9);
			colour = mix(above, bed, clamp(f, 0.0, 1.0));
		}
		gl_FragColor = vec4(min(colour, vec3(9.0)), 1.0);
	}`
};

export const AIR = {
	vertexShader: /* glsl */ `
	attribute vec4 born;
	uniform float uTime, uLevel, uHigh;
	varying float vGone;
	void main() {
		float age = uTime - born.w;
		float roll = fract(born.x * 13.7 + born.z * 9.1 + float(gl_VertexID) * 0.618);
		float size = 0.0025 + 0.011 * roll * roll;
		vec3 at = born.xyz;
		at.y += age * (0.16 + 16.0 * size);
		at.x += 0.03 * sin(age * 7.0 + roll * 40.0) * min(age * 3.0, 1.0);
		at.z += 0.03 * cos(age * 6.0 + roll * 60.0) * min(age * 3.0, 1.0);
		vGone = age < 0.0 || age > 5.0 || at.y > uLevel - 0.01 ? 1.0 : 0.0;
		vec4 seen = viewMatrix * vec4(at, 1.0);
		gl_Position = vGone > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * seen;
		gl_PointSize = clamp(size * uHigh * projectionMatrix[1][1] / max(-seen.z, 0.08), 1.0, 90.0);
	}`,
	fragmentShader: /* glsl */ `
	uniform vec3 uLand;
	varying float vGone;
	void main() {
		vec2 p = gl_PointCoord * 2.0 - 1.0;
		float r = dot(p, p);
		if (r > 1.0) discard;
		// A bubble is a mirror at its rim and nearly nothing in its middle.
		float rim = smoothstep(0.35, 0.95, r);
		float spark = smoothstep(0.12, 0.0, length(p - vec2(-0.3, -0.45)));
		gl_FragColor = vec4(uLand * (0.55 + spark * 2.5 + (p.y < 0.0 ? 0.5 : 0.0) * rim), clamp(0.08 + rim * 0.75 + spark, 0.0, 1.0));
	}`
};

/** Grains and threads that drift by: they fill a box around the eye and come round again. */
export const SPECK = {
	vertexShader: /* glsl */ `
	uniform float uTime, uLevel, uHigh;
	uniform vec2 uRun;
	varying float vShows;
	void main() {
		vec3 box = vec3(3.6, 2.4, 3.6);
		vec3 drift = vec3(uRun.x, 0.0, uRun.y) + 0.05 * sin(position * 40.0 + uTime * (0.3 + position.yzx));
		vec3 at = cameraPosition + (fract((position * box + drift - cameraPosition) / box) - 0.5) * box;
		vec4 seen = viewMatrix * vec4(at, 1.0);
		float far = length(seen.xyz);
		vShows = smoothstep(1.8, 0.7, far) * smoothstep(0.12, 0.3, far) * step(at.y, uLevel - 0.02);
		gl_Position = projectionMatrix * seen;
		float size = 0.0006 + 0.0016 * pow(fract(position.x * 91.7), 6.0);
		float wide = size * uHigh * projectionMatrix[1][1] / max(-seen.z, 0.1);
		vShows *= min(wide / 1.5, 1.0);
		gl_PointSize = clamp(wide, 1.5, 9.0);
	}`,
	fragmentShader: /* glsl */ `
	uniform vec3 uLand;
	varying float vShows;
	void main() {
		float r = length(gl_PointCoord * 2.0 - 1.0);
		gl_FragColor = vec4(uLand * vec3(0.3, 0.34, 0.26), vShows * 0.5 * smoothstep(1.0, 0.3, r));
	}`
};
