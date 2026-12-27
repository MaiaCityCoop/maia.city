// The clear sky as a small picture, drawn on the graphics card whenever the sun or moon has moved:
// azimuth runs across, height above the horizon runs up, finest near the horizon where the colours
// change. The lower half holds air and light scattered many times, the upper half the haze's share,
// which is turned towards the sun only when it is read, so the glow around the sun stays sharp.
import {
	DataTexture,
	DataUtils,
	HalfFloatType,
	LinearFilter,
	RepeatWrapping,
	RGBAFormat,
	ShaderMaterial,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { AIR, airTables, HOME, M_SIZE, T_SIZE } from './atmosphere';
import { sky } from './uniforms';

type Rgb3 = readonly [number, number, number];
const WIDE = 256;
const HIGH = 96;

export const FULL = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Reads the picture: skyAt() for a direction, 0 below the horizon being the horizon itself. */
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uSkyMap;
uniform vec3 uSunDir;
float hazePhase(float c, float g) {
	float g2 = g * g;
	return 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}
/** g is how sharply haze throws light forward: less than the real ${AIR.mieG} blurs the sun's glow. */
vec3 skyAt(vec3 dir, float g) {
	float up = sqrt(clamp(asin(clamp(dir.y, 0.0, 1.0)) / 1.5707963, 0.0, 1.0));
	vec2 at = vec2(atan(dir.z, dir.x) / 6.2831853, (up * ${HIGH - 1}.0 + 0.5) / ${2 * HIGH}.0);
	vec3 air = textureLod(uSkyMap, at, 0.0).rgb;
	vec3 haze = textureLod(uSkyMap, at + vec2(0.0, 0.5), 0.0).rgb;
	return air + haze * hazePhase(dot(dir, uSunDir), g);
}`;

const DRAW = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uThrough, uAgain;
uniform vec3 uSunDir, uMoonDir, uNightGlow, uGain;
uniform float uMoon;
const float EARTH = ${AIR.earth.toFixed(1)}, TOP = ${AIR.top.toFixed(1)};
const vec3 RAYLEIGH = vec3(${AIR.rayleigh.join(', ')});
const vec3 OZONE = vec3(${AIR.ozone.join(', ')});

vec3 through(float r, float mu) {
	float deep = sqrt(TOP * TOP - EARTH * EARTH);
	float rho = sqrt(max(r * r - EARTH * EARTH, 0.0));
	float d = max(-r * mu + sqrt(max(r * r * (mu * mu - 1.0) + TOP * TOP, 0.0)), 0.0);
	float least = TOP - r;
	vec2 at = clamp(vec2((d - least) / max(rho + deep - least, 1.0), rho / deep), 0.0, 1.0);
	vec2 size = vec2(${T_SIZE[0]}.0, ${T_SIZE[1]}.0);
	float edge = -sqrt(max(1.0 - EARTH * EARTH / (r * r), 0.0));
	return texture2D(uThrough, (at * (size - 1.0) + 0.5) / size).rgb
		* smoothstep(-0.00465, 0.00465, mu - edge);
}
vec3 again(float r, float mu) {
	vec2 at = clamp(vec2(mu * 0.5 + 0.5, sqrt(max((r - EARTH - 10.0) / (TOP - EARTH - 20.0), 0.0))),
		0.0, 1.0);
	vec2 size = vec2(${M_SIZE[0]}.0, ${M_SIZE[1]}.0);
	return texture2D(uAgain, (at * (size - 1.0) + 0.5) / size).rgb;
}
void main() {
	float haze = step(0.5, vUv.y);
	float row = clamp((fract(vUv.y * 2.0) * ${HIGH}.0 - 0.5) / ${HIGH - 1}.0, 0.0, 1.0);
	float up = row * row * 1.5707963, turn = vUv.x * 6.2831853;
	vec3 dir = vec3(cos(up) * cos(turn), sin(up), cos(up) * sin(turn));
	float r = EARTH + ${HOME}.0;
	float far = -r * dir.y + sqrt(r * r * (dir.y * dir.y - 1.0) + TOP * TOP);
	float toSun = dot(dir, uSunDir), toMoon = dot(dir, uMoonDir);
	vec3 seen = vec3(1.0), light = vec3(0.0);
	float from = 0.0;
	for (int i = 1; i <= 28; i++) {
		float s = float(i) / 28.0, to = far * s * s, t = 0.5 * (from + to), length_ = to - from;
		from = to;
		float here = sqrt(t * t + 2.0 * r * dir.y * t + r * r), high = max(here - EARTH, 0.0);
		vec3 air = RAYLEIGH * exp(-high / ${AIR.rayleighHeight.toFixed(1)});
		float dust = exp(-high / ${AIR.mieHeight.toFixed(1)});
		vec3 loss = air + ${AIR.mieLoss} * dust + OZONE * max(0.0, 1.0 - abs(high - 25000.0) / 15000.0);
		float muSun = (r * uSunDir.y + t * toSun) / here, muMoon = (r * uMoonDir.y + t * toMoon) / here;
		vec3 sun = through(here, muSun), moon = through(here, muMoon);
		vec3 part;
		if (haze > 0.5) part = ${AIR.mie} * dust * sun * uGain;
		else part = (air * 0.0596831 * (1.0 + toSun * toSun) * sun + (air + ${AIR.mie} * dust)
				* again(here, muSun)) * uGain
			+ (air * 0.0596831 * (1.0 + toMoon * toMoon) * moon
				+ ${AIR.mie} * dust * moon * 0.12 + (air + ${AIR.mie} * dust) * again(here, muMoon)) * uMoon;
		vec3 kept = exp(-loss * length_);
		light += seen * part * (1.0 - kept) / max(loss, vec3(1e-12));
		seen *= kept;
	}
	// A million and a half people's lamps light the air from below: warm, and thickest at the horizon.
	if (haze < 0.5) light += uNightGlow * (vec3(0.1, 0.17, 0.34) + 0.9 * exp(-up * 5.0));
	gl_FragColor = vec4(min(light, vec3(6e4)), 1.0);
}`;

function table(data: Float32Array, [w, h]: readonly [number, number]): DataTexture {
	const half = new Uint16Array(data.length);
	for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]!);
	const texture = new DataTexture(half, w, h, RGBAFormat, HalfFloatType);
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
}

export class SkyMap {
	private target = new WebGLRenderTarget(WIDE, HIGH * 2, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		wrapS: RepeatWrapping,
		depthBuffer: false
	});
	private quad: FullScreenQuad;
	private material: ShaderMaterial;
	private drawn = new Float64Array(4).fill(NaN);
	private now = new Float64Array(4);

	constructor() {
		const { through, again } = airTables();
		this.material = new ShaderMaterial({
			uniforms: {
				uThrough: { value: table(through, T_SIZE) },
				uAgain: { value: table(again, M_SIZE) },
				uSunDir: sky.uSunDir,
				uMoonDir: sky.uMoonDir,
				uGain: { value: new Vector3() },
				uMoon: { value: 0 },
				uNightGlow: { value: new Vector3() }
			},
			vertexShader: FULL,
			fragmentShader: DRAW,
			depthTest: false,
			depthWrite: false
		});
		this.quad = new FullScreenQuad(this.material);
		sky.uSkyMap.value = this.target.texture;
	}

	/** Draws the sky again if its lights have moved or changed since the last time. */
	update(renderer: WebGLRenderer, gain: Rgb3, moon: number, glow: number): boolean {
		const { uSunDir, uMoonDir } = sky;
		const { now, drawn } = this;
		now[0] = uSunDir.value.y;
		now[1] = gain[2];
		now[2] = moon * (1 + uMoonDir.value.y);
		now[3] = glow;
		let same = true;
		for (let i = 0; i < 4; i++) same &&= Math.abs(now[i]! - drawn[i]!) <= 2e-4 * Math.abs(now[i]!);
		if (same) return false;
		drawn.set(now);
		const u = this.material.uniforms;
		(u.uGain!.value as Vector3).set(...gain);
		// Moonlight on air is lifted more than moonlight on roofs: a night sky is blue, never black.
		u.uMoon!.value = moon * 3;
		(u.uNightGlow!.value as Vector3).set(1, 0.72, 0.5).multiplyScalar(glow);
		const before = renderer.getRenderTarget();
		renderer.setRenderTarget(this.target);
		this.quad.render(renderer);
		renderer.setRenderTarget(before);
		return true;
	}

	dispose(): void {
		this.target.dispose();
		this.material.uniforms.uThrough!.value.dispose();
		this.material.uniforms.uAgain!.value.dispose();
		this.material.dispose();
		this.quad.dispose();
	}
}
