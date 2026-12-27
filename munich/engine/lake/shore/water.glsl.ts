// The water of the lake in GLSL: how it is rough, what lies on it, what it mirrors, and how much
// of the bed shines through. The bed itself knows how deep it lies (WATER_BODY is in both).
import { DEEPEST, LEVEL } from '../place';
import { PLAN_GLSL } from './plan';
import { WAVES } from './ripple';
import { MOST } from './wakes';

/** What a metre of this water takes from light, red green blue: green-brown, clear to an arm's
 * depth or so near the bank. Set against photographs of the shallow south end. */
export const WATER_BODY = /* glsl */ `
const float LAKE_LEVEL = ${LEVEL.toFixed(3)};
const vec3 LAKE_LOSS = vec3(1.12, 1.06, 2.2);
/** How far light goes through the water from a depth to an eye over it. */
float lakeWay(float deep, float facing) {
	// Under water every ray is steeper: Snell's law.
	return deep * (1.0 + 1.0 / sqrt(1.0 - (1.0 - facing * facing) / 1.77));
}
vec3 lakeClear(float deep, float facing) { return exp(-LAKE_LOSS * lakeWay(deep, facing)); }
`;

/** The long, low waves boats ride on (ripple.ts), as slopes. */
const LONG = WAVES.map(({ x, z, long, high }) => {
	const k = (Math.PI * 2) / long;
	const f = (v: number) => v.toFixed(5);
	const steep = high * k;
	return `seen = 1.0 - smoothstep(${f(long * 0.2)}, ${f(long * 0.5)}, pixel);
	sum += vec2(${f(x)}, ${f(z)}) * ${f(steep)} * seen
		* cos(dot(at, vec2(${f(k * x)}, ${f(k * z)})) - ${f(Math.sqrt(9.81 * k))} * uTime);
	lost += ${(0.5 * steep * steep).toFixed(8)} * (1.0 - seen * seen);`;
}).join('\n\t');

/** The breeze: slope of the surface in xy, and in z the mean square of what is too fine to see. */
export const RIPPLES = /* glsl */ `
uniform sampler2D tSlopes;
float lakeHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float lakeNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(lakeHash(i), lakeHash(i + vec2(1, 0)), f.x),
		mix(lakeHash(i + vec2(0, 1)), lakeHash(i + vec2(1, 1)), f.x), f.y);
}
/** The long waves of ripple.ts, but as wind makes them: crooked fronts in groups that come and go.
 * Slope in xy, and in z what is lost of them where a pixel is as wide as a wave. */
vec3 longWaves(vec2 at, vec2 plain) {
	float pixel = length(fwidth(plain));
	vec2 sum = vec2(0.0);
	float lost = 0.0, seen;
	${LONG}
	return vec3(sum, lost);
}
vec3 ripples(vec2 at, float bank) {
	float speed = length(uWind);
	vec2 to = uWind / max(speed, 0.01);
	mat2 turn = mat2(to.x, -to.y, to.y, to.x);
	vec2 p = turn * at;
	// Breaths of wind wander over the water as darker, rougher fields; trees keep the bank calm.
	vec2 g = p * vec2(0.011, 0.021) - vec2(uTime * 0.0034 * speed, 0.0);
	float breath = lakeNoise(g) * 0.6 + lakeNoise(g * 2.7 + 7.1) * 0.28 + lakeNoise(g * 6.1 + 3.3) * 0.12;
	float lee = smoothstep(0.0, 13.0, bank);
	float gust = smoothstep(0.34, 0.68, breath);
	float strong = min(0.0085 + 0.0075 * speed, 0.11);
	float wide = strong * mix(0.62, 1.0, lee) * mix(0.55, 1.15, gust);
	float fine = strong * mix(0.4, 1.0, lee) * mix(0.1, 1.5, gust * gust);
	float t = uTime;
	vec4 a = texture2D(tSlopes, (p - vec2(0.62 * t, 0.05 * t)) / 23.0);
	vec4 b = texture2D(tSlopes, (p.yx * vec2(1.0, -1.0) * 0.98 + vec2(0.11 * t, 0.36 * t)) / 8.3 + 0.37);
	vec4 c = texture2D(tSlopes, (mat2(0.93, 0.37, -0.37, 0.93) * p - vec2(0.27 * t, 0.02 * t)) / 2.9 + 0.71);
	vec3 w = vec3(wide * 0.55, mix(wide, fine, 0.45) * 0.62, fine * 0.75);
	vec2 sb = vec2(-b.y, b.x);
	vec2 sc = vec2(0.93 * c.x - 0.37 * c.y, 0.37 * c.x + 0.93 * c.y);
	vec2 lean = a.xy * w.x + sb * w.y + sc * w.z;
	vec3 lost = max(vec3(a.z - dot(a.xy, a.xy), b.z - dot(b.xy, b.xy), c.z - dot(c.xy, c.xy)), 0.0);
	vec2 bent = vec2(lakeNoise(at * 0.061), lakeNoise(at * 0.053 + 9.0)) - 0.5;
	float group = smoothstep(0.32, 0.72, lakeNoise(at * 0.083 - vec2(uTime * 0.05, 0.0) + 4.0));
	vec3 swell = longWaves(at + bent * 6.5, at) * smoothstep(0.0, 6.0, bank) * (0.2 + 0.8 * group);
	return vec3(lean * turn + swell.xy, dot(lost, w * w) + swell.z);
}
`;

/** The waves behind whatever swims (wakes.ts). */
const WAKES = /* glsl */ `
uniform vec4 uWake[${MOST}];
uniform float uWakeWide[${MOST}];
/** What is left of waves of a length where a pixel is as wide; the rest makes the water rough. */
float wakeRough = 0.0;
float wakeSeen(float long_, float pixel, float steep) {
	float seen = smoothstep(0.42, 0.14, pixel / long_);
	wakeRough += 0.5 * steep * steep * (1.0 - seen * seen);
	return seen;
}
/** Slope in xy, foam in z, and in w how much of the breeze's ripples the wake has pressed flat. */
vec4 wakesAt(vec2 at, float pixel) {
	vec4 sum = vec4(0.0);
	for (int i = 0; i < ${MOST}; i++) {
		float wide = uWakeWide[i];
		if (wide <= 0.0) break;
		vec2 d = at - uWake[i].xy;
		float speed = length(uWake[i].zw);
		float r = length(d);
		if (r > 4.0 + speed * 30.0 + wide * 3.0) continue;
		// A hull never lies quite still.
		float ring = exp(-max(r - wide * 0.5, 0.0) / (0.35 + wide * 0.8)) * smoothstep(0.0, wide * 0.6, r);
		float rk = 14.0 / sqrt(wide + 0.15);
		float rise = ring * 0.028;
		sum.xy += d / max(r, 0.01) * cos(r * rk - uTime * sqrt(9.81 * rk)) * rise
			* wakeSeen(6.2831853 / rk, pixel, rise);
		if (speed < 0.04) continue;
		vec2 way = uWake[i].zw / speed;
		float back = -dot(d, way), off = dot(d, vec2(-way.y, way.x)), far = abs(off);
		// Bow waves stand in a wedge of nineteen degrees whatever the speed; only their length grows.
		float s = back + wide * 0.9;
		if (s <= 0.0) continue;
		float long_ = 6.2831853 * speed * speed / 9.81;
		float k = 6.2831853 / max(long_ * 0.72, 0.09);
		float arm = far - s * 0.33 - wide * 0.2;
		float thick = 0.1 + wide * 0.15 + s * 0.085;
		float fade = exp(-s / (2.0 + speed * 9.0)) * smoothstep(0.0, 0.4, s);
		float high = exp(-arm * arm / (thick * thick)) * fade;
		vec2 crest = way * -0.62 + vec2(-way.y, way.x) * sign(off) * 0.78;
		float steep = 0.13 * min(speed, 1.6) * min(wide + 0.25, 1.4);
		sum.xy += crest * cos(k * dot(vec2(s, far), vec2(0.62, 0.78))) * high * steep
			* wakeSeen(6.2831853 / k, pixel, high * steep);
		// Behind the stern the waves run across, and the water is stirred smooth.
		float inside = exp(-pow(far / (wide * 0.45 + s * 0.12), 2.0)) * fade;
		long_ = max(long_, 0.12);
		sum.xy -= way * cos(back * 6.2831853 / long_) * inside * steep * 0.45
			* wakeSeen(long_, pixel, inside * steep * 0.45);
		float churn = exp(-pow(far / (wide * 0.32 + s * 0.02), 2.0)) * exp(-s / (0.8 + speed * 2.4));
		float froth = lakeNoise(at * 9.0 + way * uTime) * lakeNoise(at * 23.0);
		sum.z += churn * smoothstep(0.3, 1.2, speed * wide) * smoothstep(0.16, 0.5, froth);
		sum.w = max(sum.w, exp(-pow(far / (wide * 0.6 + s * 0.05), 2.0)) * fade);
	}
	return sum;
}
`;

/** Rain on the water: every drop leaves a ring that widens and is gone within a second. */
const RAIN = /* glsl */ `
uniform float uRain;
vec2 rainRings(vec2 at) {
	vec2 sum = vec2(0.0);
	if (uRain <= 0.0) return sum;
	for (int i = 0; i < 3; i++) {
		vec2 p = at * (3.2 + 1.3 * float(i)) + float(i) * 23.7;
		vec2 cell = floor(p);
		float beat = uTime * (0.9 + 0.35 * lakeHash(cell + 2.2)) + lakeHash(cell + 9.1) * 7.0;
		float turn = floor(beat), t = beat - turn;
		if (lakeHash(cell + turn * 3.7) > uRain) continue;
		vec2 d = fract(p) - 0.5 - 0.3 * (vec2(lakeHash(cell + turn), lakeHash(cell - turn)) - 0.5);
		float r = length(d), front = r - t * 0.34;
		sum += d / max(r, 0.01) * sin(front * 46.0) * exp(-front * front * 420.0) * (1.0 - t) * 0.32;
	}
	return sum;
}
`;

/** Leaves, pollen and down that lie on the water and gather where the wind leaves them. */
const FLOATING = /* glsl */ `
uniform vec4 uAdrift;
uniform vec3 uAdriftTone;
/** Colour and cover. */
vec4 adrift(vec2 at, float bank, float pixel) {
	vec2 drift = at - uWind * uTime * 0.004;
	float gather = lakeNoise(drift * 0.16) * 0.55 + lakeNoise(drift * 0.55 + 9.0) * 0.45;
	float near = exp(-bank / 2.6);
	float film_ = uAdrift.y * smoothstep(0.5, 0.9, gather + near * 0.34) * (0.35 + 0.65 * near);
	float dust = film_ * (0.45 + 0.55 * lakeNoise(at * 31.0));
	vec4 sum = vec4(vec3(0.34, 0.33, 0.16), dust * 0.5);
	float much = uAdrift.x * (0.1 + 1.6 * near) * smoothstep(0.42, 0.74, gather + near * 0.2);
	if (much < 0.002) return sum;
	float leaf = 0.0, luck = 0.0;
	for (int i = 0; i < 2; i++) {
		vec2 p = drift * (i == 0 ? 7.0 : 11.0) + float(i) * 17.0;
		vec2 cell = floor(p);
		float dice = lakeHash(cell + 3.1);
		if (dice > much) continue;
		float a = lakeHash(cell + 7.7) * 6.2831853;
		vec2 q = fract(p) - 0.5 - 0.2 * (vec2(lakeHash(cell), lakeHash(cell + 1.7)) - 0.5);
		q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
		// A lens with a stalk, one leaf broad and the next one narrow.
		float along = q.x / 0.32, broad = 0.07 + 0.1 * lakeHash(cell + 5.3);
		float rim = max(broad * (1.0 - along * along), 0.012 * step(abs(q.x - 0.36), 0.09)) - abs(q.y);
		float one = smoothstep(-pixel * 4.0, pixel * 4.0, rim);
		if (one > leaf) { leaf = one; luck = lakeHash(cell + 11.3); }
	}
	vec3 tone = uAdriftTone * mix(vec3(0.62, 0.55, 0.5), vec3(1.25, 1.1, 0.8), luck);
	// Too far to see one leaf, what is left is their share of the water.
	leaf = mix(leaf, much * 0.3, smoothstep(0.02, 0.07, pixel));
	return vec4(mix(sum.rgb, tone, step(0.01, leaf)), max(sum.a, leaf * 0.95));
}
`;

/** First ice: from the bank outwards, grey glass with white seams, dusted with snow. */
const ICE = /* glsl */ `
uniform float uIce;
/** Cover in x, white in y. */
vec2 iceAt(vec2 at, float bank) {
	if (uIce <= 0.0) return vec2(0.0);
	float edge = lakeNoise(at * 0.13) * 0.6 + lakeNoise(at * 0.7 + 4.0) * 0.28 + lakeNoise(at * 3.1) * 0.12;
	float cover = smoothstep(-0.02, 0.05, uIce * 1.5 - bank * 0.055 - edge * 0.62);
	float cells_ = abs(lakeNoise(at * 0.45 + 2.0) - lakeNoise(at * 0.62 + 31.0));
	float seam = smoothstep(0.02, 0.0, cells_) * 0.5;
	float rime = smoothstep(0.45, 0.8, lakeNoise(at * 1.7) * 0.6 + lakeNoise(at * 7.0) * 0.4) * 0.35;
	float rim = smoothstep(0.9, 0.2, cover) * 0.4;
	return vec2(cover, clamp(seam + rime + rim + uSnow * smoothstep(0.3, 0.7, edge), 0.0, 1.0));
}
`;

const MIRROR = /* glsl */ `
uniform sampler2D tMirror;
uniform mat4 uMirror;
uniform vec3 uMirrorEye;
uniform float uMirrorFine;
float lakeFresnel(float facing) { return 0.02 + 0.98 * pow(max(1.0 - facing, 0.0), 5.0); }
/** What the water shows in a direction from a point of it. */
vec3 mirrored(vec3 at, vec3 way, vec3 calm, float stood, float blur) {
	// Something near moves less in the waves than something far: it is found where it stands.
	vec4 to = uMirror * vec4(at + way * stood, 1.0);
	vec2 uv = to.xy / to.w * 0.5 + 0.5;
	vec2 rim = clamp(uv, 0.004, 0.996);
	float lod = log2(max(blur * uMirrorFine, 1.0));
	return textureLod(tMirror, rim, lod).rgb;
}
`;

export const WATER_HEAD = [
	PLAN_GLSL,
	WATER_BODY,
	RIPPLES,
	WAKES,
	RAIN,
	FLOATING,
	ICE,
	MIRROR,
	/* glsl */ `
vec3 lakeLean = vec3(0.0);
vec2 lakeIce = vec2(0.0);
vec4 lakeAdrift = vec4(0.0);
float lakeShine = 0.0, lakeCover = 1.0, lakeSolid = 0.0, lakeFacing = 1.0;
vec3 lakeUp = vec3(0.0, 1.0, 0.0);
`
].join('\n');

/** At the horizon a pixel's middle can lie outside the flat triangle it shows. What is known there
 * runs to infinity, and one such dot blooms into a white star: it gets the colour of far haze. */
export const SOUND = /* glsl */ `
	gl_FragColor.rgb = dot(gl_FragColor.rgb, vec3(1.0)) < 1e4 ? min(gl_FragColor.rgb, vec3(80.0)) : vec3(0.09, 0.11, 0.08);`;

/** Before the light: how the surface leans, what lies on it, how much of the bed it hides. */
export const WATER_COLOUR = /* glsl */ `
	float bank = -lakePlan(vCity.xz).x;
	if (bank < -1.5) discard;
	bank = max(bank, 0.0);
	vec3 toEye = normalize(cameraPosition - vCity);
	float pixel = length(fwidth(vCity.xz)) * 0.5;
	lakeLean = ripples(vCity.xz, bank);
	vec4 wake = wakesAt(vCity.xz, pixel);
	lakeLean.xy = lakeLean.xy * (1.0 - 0.7 * wake.w) + wake.xy;
	lakeLean.z = lakeLean.z * (1.0 - wake.w) + wakeRough;
	// Rings are three or four centimetres from crest to crest; farther off they are only roughness.
	float near_ = smoothstep(0.03, 0.008, pixel);
	lakeLean.xy += rainRings(vCity.xz) * near_;
	lakeLean.z += uRain * 0.004 * (1.0 - near_);
	lakeIce = iceAt(vCity.xz, bank);
	lakeLean *= 1.0 - lakeIce.x;
	lakeAdrift = adrift(vCity.xz, bank, pixel);
	lakeUp = normalize(vec3(-lakeLean.x, 1.0, -lakeLean.y));
	// A wave that turns away from the eye is hidden behind the next one; what shows is less steep.
	float facing = dot(lakeUp, toEye);
	lakeFacing = max(facing, 0.02 + toEye.y * 0.5);
	float deep = ${DEEPEST.toFixed(2)} * (1.0 - exp(-max(bank - 0.4, 0.0) / 8.0)) + 0.24 * smoothstep(0.0, 0.8, bank);
	vec3 clear = lakeClear(deep, lakeFacing);
	float through = dot(clear, vec3(0.3, 0.5, 0.2));
	// Averaged over waves too small to see, the grazing mirror is a little weaker than Fresnel's.
	lakeShine = lakeFresnel(lakeFacing + 0.55 * sqrt(lakeLean.z)) * (1.0 - 0.6 * lakeIce.y);
	lakeSolid = clamp(max(lakeAdrift.a, max(wake.z * 0.8, lakeIce.x * (0.35 + 0.6 * lakeIce.y))), 0.0, 1.0);
	lakeCover = 1.0 - (1.0 - lakeShine) * through * (1.0 - lakeSolid);
	// Light that comes back out of the water itself: algae and silt, green over the deep.
	vec3 body = vec3(0.062, 0.074, 0.038) * (1.0 - clear) / vec3(0.95, 1.0, 0.92);
	vec3 ontop = mix(lakeAdrift.rgb, vec3(0.62, 0.66, 0.62), step(lakeAdrift.a, wake.z));
	ontop = mix(ontop, mix(vec3(0.10, 0.12, 0.115), vec3(0.72, 0.76, 0.8), lakeIce.y), lakeIce.x);
	diffuseColor.rgb = mix(body * (1.0 - lakeShine), ontop, lakeSolid);
`;

export const WATER_ROUGH = /* glsl */ `
	roughnessFactor = clamp(sqrt(1.4142 * sqrt(lakeLean.z + 0.00009)), 0.1, 0.5);
	roughnessFactor = mix(roughnessFactor, 0.55, max(lakeIce.x * lakeIce.y, lakeAdrift.a * 0.7));
`;

/** After the light: the mirror instead of the sky's blurred picture, and the cover as alpha. */
export const WATER_LIGHT = /* glsl */ `
	{
		vec3 toEye = normalize(cameraPosition - vCity);
		vec3 calm = reflect(-toEye, vec3(0.0, 1.0, 0.0));
		vec4 flat_ = uMirror * vec4(vCity + calm * 40.0, 1.0);
		// The mirror's alpha says how near the thing is that stands there.
		float over = textureLod(tMirror, flat_.xy / flat_.w * 0.5 + 0.5, 1.0).a;
		float stood = clamp(1.0 / max(over, 0.0005) - distance(uMirrorEye, vCity), 0.4, 2000.0);
		float spread = sqrt(lakeLean.z);
		float noise = interleavedGradientNoise(gl_FragCoord.xy);
		// The dither hides the steps between six leans close by; far off it would show as a weave.
		float calmer = 1.0 - 0.8 * smoothstep(25.0, 90.0, distance(uMirrorEye.xz, vCity.xz));
		vec3 sum = vec3(0.0);
		vec2 along = normalize(toEye.xz + 1e-4), across = vec2(-along.y, along.x);
		for (int i = 0; i < 6; i++) {
			// Six leans out of the many in this pixel, as they are spread along the view: a mirror of
			// waves draws everything out to and from the viewer and hardly sideways.
			float at_ = float(i) - 2.5, side = at_ < 0.0 ? -1.0 : 1.0;
			float q = side * (0.21 + 0.46 * (abs(at_) - 0.5) + 0.125 * (abs(at_) - 0.5) * (abs(at_) - 1.5));
			q += (noise - 0.5) * 0.3 * calmer;
			vec2 lean = -lakeUp.xz / lakeUp.y;
			lean += (along * q + across * 0.6 * sin(float(i) * 2.4 + noise * 2.0 * calmer)) * spread * 0.707;
			vec3 up = normalize(vec3(-lean.x, 1.0, -lean.y));
			vec3 way = reflect(-toEye, up);
			way.y = abs(way.y) + 0.002;
			sum += mirrored(vCity, way, calm, stood, spread * clamp(stood / 30.0, 0.0, 1.0));
		}
		reflectedLight.indirectSpecular = sum / 6.0 * lakeShine * (1.0 - lakeSolid);
		// Water under trees gets no more sky than they leave it.
		reflectedLight.directSpecular *= 1.0 - lakeSolid;
	}
`;
