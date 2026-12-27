// The last step of a picture taken in the water: how light is lost on its way through it, the line
// where the surface cuts the picture, and the drops that run off the eye after a dive. It hangs in
// the pipeline only while somebody is in the water.
import { type PerspectiveCamera, type ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import type { Pass } from '../../../render/pipeline';
import { paint, READ, step } from '../../../render/quad';
import { sky, view } from '../../../sky/uniforms';

const LOOK = /* glsl */ `
uniform sampler2D tColour, tDepth;
uniform mat4 uRay;
uniform vec4 uWater;
uniform vec3 uSwallow, uOwnLight;
uniform vec2 uGlass, uShape;
uniform vec3 uEye, uLightDir, uShine, uLand;
uniform vec2 uRun;
${READ}
float roll(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(roll(i), roll(i + vec2(1, 0)), f.x),
		mix(roll(i + vec2(0, 1)), roll(i + vec2(1, 1)), f.x), f.y);
}
/** Drops that hang on the glass and run down it: how far each throws the picture aside. */
vec3 drops(vec2 at, float grid, float many, float time) {
	vec2 p = at * grid;
	p.y += time * (0.35 + 0.5 * roll(vec2(floor(p.x), grid)));
	vec2 cell = floor(p);
	float luck = roll(cell + grid);
	if (luck > many) return vec3(0.0);
	vec2 mid = vec2(0.3 + 0.4 * roll(cell + 3.7), 0.3 + 0.4 * roll(cell + 9.1));
	vec2 to = fract(p) - mid;
	to.x += 0.05 * sin(to.y * 9.0 + luck * 40.0);
	to.y *= to.y > 0.0 ? 0.62 : 1.0;
	float size = 0.1 + 0.16 * roll(cell + 5.3);
	float r = length(to) / size;
	float dome = smoothstep(1.0, 0.72, r);
	return vec3(to / size * dome * r, dome);
}
/** Shafts of sun that the waves let through, seen from the side between here and "far". */
float shafts(vec3 ray, float far, float time) {
	float sum = 0.0;
	// Always at the same steps: the field is soft, and a grain in them would show as a dotted screen.
	float jump = min(far, 6.0) / 12.0, from = jump * 0.5;
	for (int i = 0; i < 12; i++) {
		vec3 at = uEye + ray * (from + jump * float(i));
		float deep = uEye.y + uWater.x - at.y;
		if (deep < 0.0) break;
		vec2 top = at.xz + uLightDir.xz * 0.75 / max(uLightDir.y, 0.4) * deep;
		float lit = noise(top * 1.7 + time * vec2(0.4, 0.25)) * noise(top * 0.9 - time * vec2(0.2, 0.3));
		sum += smoothstep(0.22, 0.6, lit) * exp(-0.35 * (deep + from + jump * float(i)));
	}
	return sum * jump;
}
vec2 slope(vec2 p) {
	float h = noise(p);
	return vec2(noise(p + vec2(0.12, 0.0)) - h, noise(p + vec2(0.0, 0.12)) - h) / 0.12;
}
/** The water an arm's length off: ripples finer than the river's own waves, and in the green
 * below them the rays of the sun, which run together around the shadow of one's own head. */
vec3 skin(vec3 colour, vec3 ray, float seen, float time) {
	float far = -uWater.x / max(-ray.y, 0.02);
	float shows = smoothstep(6.0, 1.2, far) * smoothstep(0.3, 0.16, abs(far - seen) / max(far, 0.35));
	if (ray.y > -0.02 || shows < 0.01) return colour;
	vec2 at = uEye.xz + ray.xz * far - uRun;
	vec2 lean = slope(at * 3.7 + time * vec2(0.35, 0.2)) * 0.05
		+ slope(at.yx * 9.0 - time * vec2(0.5, 0.7)) * 0.04
		+ slope(at * 23.0 + time * vec2(1.1, -0.8)) * 0.028 * smoothstep(3.0, 0.8, far);
	vec3 up = normalize(vec3(-lean.x, 1.0, -lean.y));
	float flat_ = pow(1.0 - max(-ray.y, 0.0), 5.0), now = pow(1.0 - max(dot(-ray, up), 0.0), 5.0);
	vec3 sky = uLand * vec3(0.42, 0.55, 0.72);
	colour += (sky - colour * 0.5) * clamp(now - flat_, -0.5, 0.6) * shows;
	vec3 down = refract(ray, up, 0.75), sun = refract(-uLightDir, vec3(0.0, 1.0, 0.0), 0.75);
	vec3 off = down - sun * dot(down, sun);
	vec3 side = normalize(cross(sun, vec3(0.0, 0.0, 1.0)));
	float wide = max(length(off), 1e-4);
	vec2 round_ = vec2(dot(off, side), dot(off, cross(side, sun))) / wide;
	float rays = noise(round_ * 5.5 + 40.0 + time * 0.22) * noise(round_ * 14.0 + 90.0 - time * 0.35);
	rays = smoothstep(0.1, 0.85, rays) * smoothstep(0.03, 0.35, wide) * smoothstep(1.0, 0.3, wide);
	return colour + uShine * uOwnLight / max(uLand, vec3(0.05)) * rays * 0.4 * (1.0 - now) * shows;
}
void main() {
	vec2 ndc = vUv * 2.0 - 1.0;
	vec3 ray = normalize((uRay * vec4(ndc, 1.0, 1.0)).xyz);
	vec3 ahead = normalize((uRay * vec4(0.0, 0.0, 1.0, 1.0)).xyz);
	float time = uWater.y;
	vec2 uv = vUv;
	// Drops first: they lie on the glass, in front of everything.
	float shine = 0.0;
	if (uGlass.x > 0.001) {
		vec2 flat_ = vec2(vUv.x * uShape.x, vUv.y);
		float left = uGlass.x;
		vec3 d = drops(flat_, 5.0, left * 0.16, time * 1.6) + drops(flat_ + 0.37, 11.0, left * 0.2, time * 0.8);
		d += drops(flat_ + 0.71, 23.0, left * 0.14, time * 0.16);
		// For a moment it is a whole sheet of water that slides down.
		float film = smoothstep(0.7, 1.0, left);
		vec2 slides = vec2(noise(flat_ * vec2(9.0, 3.0) + vec2(0.0, time * 5.0)),
			noise(flat_ * vec2(7.0, 2.6) + vec2(4.0, time * 6.0))) - 0.5;
		// Near the picture's edge there is nothing beside it to show.
		vec2 room = smoothstep(vec2(0.0), vec2(0.09), min(vUv, 1.0 - vUv));
		uv -= (d.xy * 0.03 - slides * film * 0.03) * room.x * room.y;
		shine = d.z * 0.1 * max(-d.y, 0.0);
	}
	// The glass stands a hand before the eye; there the surface cuts the picture.
	vec3 glass = ray * (0.15 / max(dot(ray, ahead), 0.2));
	vec2 along = normalize(ahead.xz + 1e-4);
	float side = dot(glass.xz, vec2(-along.y, along.x));
	float lap = 0.011 * sin(side * 19.0 + time * 2.3) + 0.007 * sin(side * 43.0 - time * 3.7)
		+ 0.004 * sin(side * 97.0 + time * 6.1);
	float below = uWater.x - glass.y + lap;
	float line = max(fwidth(below), 1e-5);
	float wet = smoothstep(-line, line, below);
	float eyeUnder = step(0.0, uWater.x);
	if (wet > 0.0) uv += wet * 0.0035 * vec2(sin(vUv.y * 26.0 + time * 2.1), cos(vUv.x * 22.0 + time * 1.7));
	// Right at the line the water bulges up the glass and shows the picture upside down.
	float rim = smoothstep(0.011, 0.0, abs(below - 0.004));
	uv.y += rim * 0.05 * (below > 0.004 ? -1.0 : 1.0);
	uv = clamp(uv, vec2(0.001), vec2(0.999));
	vec3 colour = texture2D(tColour, uv).rgb;
	float seen = metres(texture2D(tDepth, uv).r) / max(dot(ray, ahead), 0.1);
	if (eyeUnder < 0.5) colour = skin(colour, ray, seen, time);
	if (wet > 0.0) {
		float far = seen;
		// Up to the surface, where the ray leaves the water again; from above, it has just gone in.
		if (ray.y > 0.001) far = min(far, max(uWater.x, 0.02) / ray.y);
		far = mix(1.1, far, eyeUnder);
		vec3 lets = exp(-uSwallow * far * 0.62);
		float up = clamp(ray.y * 0.5 + 0.5, 0.0, 1.0);
		vec3 glow = uOwnLight * mix(0.42, 1.25, up * up) * exp(-0.22 * max(uWater.x, 0.0));
		vec3 deep = colour * lets + glow * (1.0 - exp(-0.7 * far));
		if (eyeUnder > 0.5) deep += uShine * vec3(0.05, 0.085, 0.07) * shafts(ray, far, time);
		colour = mix(colour, deep, wet);
	}
	colour *= 1.0 - rim * 0.28;
	colour += uOwnLight * (rim * smoothstep(0.004, 0.0, abs(below + 0.003)) * 2.2 + shine * 3.0);
	gl_FragColor = vec4(colour, texture2D(tColour, uv).a);
}`;

export class Lens implements Pass {
	readonly uniforms = {
		tColour: { value: null as unknown },
		tDepth: { value: null as unknown },
		uRay: view.uRay,
		uRange: { value: new Vector2(0.1, 9000) },
		/** Metres the eye is under the surface, the clock, and the depth of the water. */
		uWater: { value: new Vector4() },
		uSwallow: { value: new Vector3() },
		uOwnLight: { value: new Vector3() },
		/** Water on the glass, 1 to 0. */
		uGlass: { value: new Vector2() },
		uShape: { value: new Vector2(1.7, 1) },
		uEye: { value: new Vector3() },
		...{ uLightDir: sky.uLightDir, uShine: sky.uShine, uLand: sky.uLand },
		/** How far the river has run past the bank: what floats in it goes along. */
		uRun: { value: new Vector2() }
	};
	private readonly material: ShaderMaterial = step(LOOK, this.uniforms as never);

	render(...[renderer, from, to, frame]: Parameters<Pass['render']>): void {
		const { uniforms: u } = this;
		const { near, far, aspect } = frame.camera as PerspectiveCamera;
		u.tColour.value = from.colour;
		u.tDepth.value = from.depth;
		u.uRange.value.set(near, far);
		u.uShape.value.set(aspect, 1);
		u.uEye.value.copy(frame.camera.position);
		paint(renderer, this.material, to);
	}

	size(): void {}

	dispose(): void {
		this.material.dispose();
	}
}
