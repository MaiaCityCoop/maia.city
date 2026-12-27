// What the parts of the building look like after ninety years of rain, boots and new paint: one
// piece of shader for each kind of the mould (form.ts), told from where a face lies in the stadium.
import { KINDS, type Kind } from './form';

const is = (...names: Kind[]) => names.map((n) => `kind == ${KINDS.indexOf(n)}`).join(' || ');

export const HEAD = /* glsl */ `
varying vec4 vFace;
varying vec4 vTint;
varying vec3 vHere;
uniform sampler2D uPrint;
/** Height of the face over its plane in millimetres, told to the light further down. */
float highMm;
float metal_;
float sheen_;
/** A thin line of chips along an edge: how much of the coat is gone at \`d\` metres from it. */
float chipped(vec2 at, float d, float wide) {
	float eat = cityNoise(at * 23.0) * 0.6 + cityNoise(at * 71.0) * 0.4;
	return smoothstep(wide * 0.1, -wide * 0.25, d - wide * eat * eat * 1.8);
}
vec3 mossy(vec3 c, float much) { return mix(c, vec3(0.075, 0.085, 0.045), much); }`;

/** Steps and terraces: cast concrete, trodden pale at the edge, black where water stands. */
const STEP = /* glsl */ `
	bool tread_ = vUpward.y > 0.6;
	// From across the pitch a stand is one even grey with broad stains, not a sum of its details.
	float mid_ = 1.0 - smoothstep(0.03, 0.16, footprint);
	float poured = cityNoise(face * vec2(1.7, 9.0)) * 0.5 + fine * 0.5;
	diffuseColor.rgb *= 0.74 + 0.34 * broad + 0.24 * (poured - 0.5) * mid_;
	// Pieces of six metres, each from another mix, with an open joint between them.
	float piece = floor(face.x / 6.1 + 0.13 * floor(here.y * 5.3));
	diffuseColor.rgb *= 1.0 + 0.16 * (cityHash(vec2(piece, floor(here.y * 5.3))) - 0.5) * (0.35 + 0.65 * mid_);
	float joint = abs(fract(face.x / 6.1 + 0.13 * floor(here.y * 5.3)) - 0.5) * 6.1;
	diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(3.035 - footprint, 3.045, joint) * near_;
	float pores = smoothstep(0.74, 0.86, cityNoise(face * 43.0)) * near_;
	diffuseColor.rgb *= 1.0 - 0.35 * pores;
	highMm = poured * 1.6 - pores * 1.4 + cityNoise(face * 61.0) * 0.6;
	if (tread_) {
		float worn = smoothstep(0.17, 0.02, face.y);
		diffuseColor.rgb *= 1.0 + 0.16 * worn;
		// Dirt, leaves and beer dry up at the foot of the next step.
		float back = smoothstep(vFace.z > 9.0 ? 0.5 : 0.2, vFace.z > 9.0 ? 0.86 : 0.42, face.y + (fine - 0.5) * 0.16);
		diffuseColor.rgb *= 1.0 - 0.34 * back;
		float puddle = smoothstep(0.52, 0.8, cityNoise(face * vec2(0.8, 2.6) + piece)) * mid_;
		diffuseColor.rgb *= 1.0 - 0.3 * puddle;
		diffuseColor.rgb = mossy(diffuseColor.rgb, 0.5 * back * smoothstep(0.6, 0.85, cityNoise(face * 1.9 + 31.0)));
		vec2 gum = face / 0.42;
		vec2 off = fract(gum) - 0.25 - 0.5 * vec2(cityHash(floor(gum)), cityHash(floor(gum) + 9.0));
		diffuseColor.rgb *= 1.0 - 0.45 * near_ * (1.0 - smoothstep(0.03, 0.055, length(off))) * step(0.66, cityHash(floor(gum) + 5.0));
	} else {
		float runs = cityNoise(vec2(face.x * 7.0, here.y * 0.7));
		diffuseColor.rgb *= 0.88 - 0.3 * mid_ * smoothstep(0.45, 0.9, runs);
		diffuseColor.rgb *= mix(1.25, 1.0, mid_);
	}
	// Mended with fresh mortar here and there: paler, with a dark rim.
	vec2 mend = floor(vec2(face.x / 1.9, here.y * 5.3 + 3.0));
	float mended = step(0.93, cityHash(mend));
	vec2 rim = vec2(fract(face.x / 1.9) * 1.9 - 0.95, face.y - 0.18);
	float blot = length(rim * vec2(1.0, 2.6)) + 0.35 * cityNoise(face * 5.0) - 0.62;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.385) * (0.85 + 0.3 * fine), mended * smoothstep(0.04, -0.04, blot) * 0.75);
	// The edge of every stair is painted, and the paint is walked off again.
	float mode = mod(vFace.z, 10.0);
	if (mode > 0.5) {
		float line = tread_ ? smoothstep(0.075, 0.068, face.y) : smoothstep(0.055, 0.048, vFace.y);
		float gone = smoothstep(0.38, 0.72, cityNoise(face * vec2(3.0, 9.0) + here.y * 7.0) * 0.55 + cityNoise(face * 31.0) * 0.45);
		vec3 coat = mode > 1.5 ? vec3(0.62, 0.42, 0.04) : vec3(0.6, 0.6, 0.57);
		diffuseColor.rgb = mix(diffuseColor.rgb, coat * (0.8 + 0.3 * fine), line * (1.0 - 0.85 * gone) * 0.92);
		if (tread_) diffuseColor.rgb *= 0.9;
	}
	if (tread_ ? face.y < 0.05 : false) {
		float bite = chipped(face, face.y, 0.028) * near_;
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.175) * (0.7 + 0.6 * fine), bite * 0.8);
		highMm -= bite * 9.0;
	}`;

const WALL = /* glsl */ `
	// Marks of the boards it was cast between, holes of the ties, rain that ran down for decades.
	vec2 board = fract(face / vec2(2.5, 1.25));
	vec2 rim = min(board, 1.0 - board) * vec2(2.5, 1.25);
	float seam = 1.0 - smoothstep(0.004, 0.012 + footprint, min(rim.x, rim.y));
	vec2 cell = floor(face / vec2(2.5, 1.25));
	diffuseColor.rgb *= (0.88 + 0.2 * cityHash(cell + 3.0)) * (0.76 + 0.3 * broad + 0.22 * (fine - 0.5));
	diffuseColor.rgb *= 1.0 - 0.32 * seam;
	vec2 tie = abs(board - vec2(0.5)) * vec2(2.5, 1.25) - vec2(0.62, 0.3);
	float hole_ = 1.0 - smoothstep(0.012, 0.02 + footprint, length(tie));
	diffuseColor.rgb *= 1.0 - 0.6 * hole_ * near_;
	float runs = cityNoise(vec2(face.x * 3.1, face.y * 0.22)) * 0.6 + cityNoise(vec2(face.x * 11.0, face.y * 0.4)) * 0.4;
	diffuseColor.rgb *= 1.0 - 0.46 * smoothstep(0.48, 0.85, runs) * (1.0 - abs(vUpward.y));
	float foot_ = smoothstep(0.9, 0.0, here.y + (fine - 0.5) * 0.9);
	diffuseColor.rgb = mossy(diffuseColor.rgb, 0.4 * foot_);
	highMm = fine * 1.4 - 2.0 * seam - 4.0 * hole_;`;

const STEEL = /* glsl */ `
	// Coat over coat on steel that hands polish and rain eats: it chips to grey, then to rust.
	diffuseColor.rgb *= 0.86 + 0.22 * broad + 0.1 * (fine - 0.5);
	vec2 at = face * vec2(1.0, 1.0) + here.xz * 0.37 + here.y * 0.7;
	float eat = cityNoise(at * 9.0) * 0.5 + cityNoise(at * 33.0) * 0.32 + cityNoise(at * 90.0) * 0.18;
	float bare_ = smoothstep(0.7, 0.75, eat + 0.12 * (broad - 0.5));
	float rusty = smoothstep(0.62, 0.84, eat + 0.16 * (cityNoise(at * 2.3) - 0.5));
	vec3 rust = mix(vec3(0.17, 0.075, 0.035), vec3(0.085, 0.045, 0.03), cityNoise(at * 60.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, rust, max(bare_, rusty * 0.45) * vFace.z);
	metal_ = 0.0;
	highMm = -bare_ * 0.8 * vFace.z + fine * 0.3;`;

const ZINC = /* glsl */ `
	float flake = cityNoise(face * 55.0 + here.xz * 3.0) * 0.6 + cityNoise(face * 21.0) * 0.4;
	diffuseColor.rgb *= 0.8 + 0.24 * broad + 0.22 * (flake - 0.5) * near_;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.12, 0.08), 0.35 * smoothstep(0.72, 0.9, cityNoise(face * vec2(5.0, 1.1) + here.y)));
	metal_ = 0.55;`;

const SHEET = /* glsl */ `
	// Trapezoid sheets 20 cm from rib to rib; dirt lies in the valleys and streaks to the gutter.
	float rib = abs(fract(face.x / 0.2) - 0.5) * 2.0;
	float fold = smoothstep(0.32, 0.6, rib);
	float away = 1.0 - smoothstep(0.03, 0.11, footprint);
	highMm = 38.0 * fold;
	float lap = fract(face.x / 1.0);
	diffuseColor.rgb *= mix(0.88, 0.76 + 0.24 * fold, away);
	diffuseColor.rgb *= 1.0 - 0.3 * away * smoothstep(0.985, 1.0, lap);
	diffuseColor.rgb *= 0.92 + 0.12 * cityHash(vec2(floor(face.x), floor(face.y / 5.5)));
	float streak = cityNoise(vec2(face.x * 4.0, face.y * 0.25)) * 0.6 + cityNoise(vec2(face.x * 17.0, face.y * 0.6)) * 0.4;
	diffuseColor.rgb *= 1.0 - 0.38 * smoothstep(0.42, 0.86, streak) * vFace.z;
	diffuseColor.rgb = mossy(diffuseColor.rgb, 0.3 * vFace.z * smoothstep(0.6, 0.9, broad));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.12, 0.08), 0.2 * smoothstep(0.78, 0.95, cityNoise(face * vec2(3.0, 0.8) + 7.0)));
	metal_ = 0.15;`;

const FLOOR = /* glsl */ `
	float grit = cityNoise(here.xz * 61.0) * 0.5 + cityNoise(here.xz * 137.0) * 0.5;
	diffuseColor.rgb *= 0.78 + 0.3 * broad + 0.34 * (grit - 0.5) * near_;
	highMm = grit * 1.5;
	if (${is('slabs')}) {
		vec2 slab = here.xz / vec2(0.5, 0.5) + vec2(0.5 * mod(floor(here.z / 0.5), 2.0), 0.0);
		vec2 in_ = abs(fract(slab) - 0.5) * 0.5;
		float gap = smoothstep(0.24 - footprint * 0.5, 0.247, max(in_.x, in_.y)) * (1.0 - smoothstep(0.03, 0.12, footprint));
		diffuseColor.rgb *= (0.88 + 0.2 * cityHash(floor(slab) + 3.0)) * (1.0 - 0.5 * gap);
		highMm -= 3.0 * gap;
	}`;

const PLASTER = /* glsl */ `
	float runs = cityNoise(vec2(face.x * 2.7, face.y * 0.3)) * 0.6 + cityNoise(vec2(face.x * 13.0, face.y * 0.5)) * 0.4;
	diffuseColor.rgb *= 0.84 + 0.2 * broad + 0.1 * (fine - 0.5);
	diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.5, 0.88, runs);
	float foot_ = smoothstep(0.75, 0.05, here.y + (fine - 0.5) * 0.7);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.17), 0.5 * foot_);
	// Coats of paint over what somebody sprayed: squares that do not quite match.
	vec2 cover = floor(face / vec2(2.3, 1.3));
	float over = step(0.8, cityHash(cover + 5.0)) * step(here.y, 2.3);
	diffuseColor.rgb *= 1.0 + 0.12 * over * (cityHash(cover) - 0.35);
	float crack = abs(cityNoise(face * 0.8 + 3.0 * cityNoise(face * 0.4)) - 0.5);
	diffuseColor.rgb *= 1.0 - 0.35 * near_ * (1.0 - smoothstep(0.002, 0.007, crack));
	highMm = cityNoise(face * 160.0) * 0.8 + fine;`;

const REST = /* glsl */ `
} else if (${is('glass')}) {
	sheen_ = 1.0;
	diffuseColor.rgb *= 0.8 + 0.4 * cityHash(floor(face / vec2(1.4, 3.0)));
} else if (${is('print')}) {
	vec4 print = texture2D(uPrint, face);
	if (print.a < 0.5) discard;
	diffuseColor.rgb = print.rgb * print.rgb * 0.9;
	diffuseColor.rgb *= 0.86 + 0.16 * broad + 0.08 * (fine - 0.5);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.23, 0.21), 0.25 * smoothstep(0.62, 0.9, cityNoise(here.xy * vec2(2.0, 6.0) + here.z * 2.0)));
} else if (${is('wood')}) {
	float grain = cityNoise(vec2(face.x * 2.0, face.y * 46.0));
	diffuseColor.rgb *= 0.66 + 0.5 * grain + 0.2 * (broad - 0.5);
	highMm = grain * 2.0;
} else if (${is('lamp')}) {
	diffuseColor.rgb *= 0.6;
} else {
	diffuseColor.rgb *= 0.88 + 0.18 * broad + 0.1 * (fine - 0.5);
	float scuff = smoothstep(0.66, 0.95, cityNoise(face * 7.0 + here.xz) * 0.6 + cityNoise(face * 27.0) * 0.4);
	diffuseColor.rgb *= 1.0 - 0.3 * scuff;
}`;

export const COLOUR = /* glsl */ `
int kind = int(vFace.w + 0.5);
vec2 face = vFace.xy;
vec3 here = vHere;
float footprint = max(length(dFdx(vHere)), length(dFdy(vHere)));
float near_ = 1.0 - smoothstep(0.004, 0.02, footprint);
diffuseColor.rgb = vTint.rgb * vTint.rgb;
highMm = 0.0;
metal_ = 0.0;
sheen_ = 0.0;
float broad = cityNoise(here.xz * 0.27 + here.y * 0.41);
float fine = cityNoise(vec2(here.x + here.z, here.y * 1.7 + here.x) * 3.1) * 0.6
	+ cityNoise(vec2(here.x - here.z, here.y + here.z) * 11.0) * 0.4;
if (${is('step')}) {${STEP}
} else if (${is('wall')}) {${WALL}
} else if (${is('steel')}) {${STEEL}
} else if (${is('zinc')}) {${ZINC}
} else if (${is('sheet')}) {${SHEET}
} else if (${is('asphalt', 'slabs')}) {${FLOOR}
} else if (${is('plaster')}) {${PLASTER}
${REST}`;

export const ROUGH = /* glsl */ `
roughnessFactor = clamp(vTint.a + 0.16 * (fine - 0.5), 0.05, 1.0);
if (${is('glass')}) roughnessFactor = 0.08;
`;

/** Lamps burn with the masts, and with the evening those under roofs and in kiosks. */
export const GLOW = /* glsl */ `
if (${is('lamp')}) totalEmissiveRadiance += vTint.rgb * vTint.rgb * (vFace.z > 0.5 ? uFlood * 42.0 : uNight * 7.0);
if (${is('print')}) totalEmissiveRadiance += diffuseColor.rgb * vFace.z * uNight * 1.6;
if (${is('glass')}) totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * vFace.z * uNight * (0.3 + 1.1 * cityHash(floor(vFace.xy / vec2(2.8, 9.0))));
`;

/** Fences and nets, seen through: single wires near by, a grey breath of them far away. */
export const VEIL = /* glsl */ `
int kind = int(vFace.w + 0.5);
vec2 face = vFace.xy;
diffuseColor.rgb = vTint.rgb * vTint.rgb;
highMm = 0.0;
metal_ = 0.0;
sheen_ = 0.0;
float fine = 0.5;
if (${is('glass')}) {
	diffuseColor.a = 0.2;
} else {
	bool knots = ${is('net')};
	float mesh_ = knots ? (vFace.z > 0.5 ? 0.12 : 0.1) : 0.05;
	float wire = knots ? 0.0024 : 0.0017;
	// A fence is woven on the slant, a net hangs in squares.
	vec2 at = knots ? face : vec2(face.x + face.y, face.x - face.y) * 0.7071;
	vec2 wide = fwidth(at);
	vec2 in_ = abs(fract(at / mesh_) - 0.5) * mesh_;
	vec2 from = mesh_ * 0.5 - in_;
	vec2 soft = max(wide, 1e-5);
	// As much of a pixel as the wire fills: never less than it would, never a stair of dots.
	vec2 on = clamp((wire + soft * 0.5 - from) / soft, 0.0, 1.0) * min(vec2(1.0), 2.0 * wire / soft + 0.0);
	vec2 full = clamp((wire + soft * 0.5 - from) / soft, 0.0, 1.0);
	on = mix(on, full, step(soft, vec2(wire)));
	float even = 2.0 * 2.0 * wire / mesh_;
	float cover = 1.0 - (1.0 - on.x) * (1.0 - on.y);
	cover = mix(cover, even, smoothstep(0.25, 0.6, max(wide.x, wide.y) / mesh_));
	diffuseColor.a = clamp(cover * (knots ? 1.15 : 1.0), 0.0, 1.0);
	if (diffuseColor.a < 0.004) discard;
}`;
