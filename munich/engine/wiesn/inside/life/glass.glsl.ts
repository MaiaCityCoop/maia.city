// The litre glass on the graphics card: where it is (in a hand, on the boards, in a waitress'
// arms), how the beer lies level in it however it is tipped, foam, bubbles, and the glass itself.
import { SPOT } from './keys';
import { HELD } from './limbs';
import { MUG, SHADE } from './mug';
import { HALL_PERSON } from './person.glsl';

const f = (v: number) => v.toFixed(5);
/** What an instance of a glass is: whose, and which of theirs. */
export const KIND = {
	own: 0,
	/** An empty one that nobody has taken away yet, and one of the ten in a waitress' arms. */
	empty: 1,
	carried: 2,
	lemonade: 12
} as const;
/** Where a waitress has her ten, their feet over the floor: four before four, two on top. */
export const TEN: readonly (readonly [number, number, number])[] = [
	...([
		[-0.165, 0.98, -0.44],
		[-0.055, 0.98, -0.45],
		[0.055, 0.98, -0.45],
		[0.165, 0.98, -0.44]
	] as const),
	...([
		[-0.225, 1.0, -0.335],
		[-0.112, 0.99, -0.34],
		[0.112, 0.99, -0.34],
		[0.225, 1.0, -0.335]
	] as const),
	...([
		[-0.057, 1.178, -0.4],
		[0.057, 1.178, -0.4]
	] as const)
];

export const GLASS_VERTEX = /* glsl */ `
in vec2 aMug;
/** Which part of the glass a corner belongs to: 0 beer, 1 foam, 2 the vessel, 3 its shade on the
 * boards, 4 the handle of a plain one; and how far up. */
in vec2 aPart;
varying vec3 vMug;
varying vec3 vMugTurn;
varying vec4 vFill;
flat varying float vMugKind;
flat varying float vMugSeed;
${HALL_PERSON}
const vec3 TEN[10] = vec3[10](${TEN.map((v) => `vec3(${v.map(f).join(', ')})`).join(', ')});
`;
export const GLASS_BODY = /* glsl */ `
	int id = int(aMug.x);
	int kind = int(aMug.y);
	Person p = personAt(id, uTime);
	mat3 stood = mat3(1.0);
	vec3 foot;
	float level = p.level;
	float size = 1.0;
	float seed = fract(p.looks.x * 53.0 + aMug.y * 0.37);
	if (kind == ${KIND.own} || kind == ${KIND.lemonade}) {
		Glass g = glassOf(p);
		mat4 m = transpose(mat4(lineOf(p, 45), lineOf(p, 46), lineOf(p, 47), vec4(0.0, 0.0, 0.0, 1.0)));
		stood = mat3(normalize(m[0].xyz), normalize(m[1].xyz), normalize(m[2].xyz));
		float c = cos(g.tip), s = sin(g.tip);
		stood = mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c) * stood;
		foot = g.palm - stood[0] * ${f(HELD.off)} - stood[1] * ${f(HELD.up)};
		if (kind == ${KIND.lemonade}) size = 0.8;
	} else if (kind == ${KIND.empty}) {
		float a = seed * 6.28318;
		foot = vec3(${f(-0.16)} + 0.1 * p.spot.x, ${f(SPOT[1])}, -0.56 + p.spot.y);
		stood = mat3(cos(a), 0.0, sin(a), 0.0, 1.0, 0.0, -sin(a), 0.0, cos(a));
		level = seed < 0.6 ? 0.0 : 0.05;
	} else {
		mat4 chest = boneOf(p, 1);
		vec3 at = TEN[kind - ${KIND.carried}];
		foot = grown(p, (chest * vec4(at, 1.0)).xyz, 0.0);
		// Handles to the middle, where the fists are.
		float a = atan(at.z + 0.32, -at.x);
		stood = mat3(cos(a), 0.0, sin(a), 0.0, 1.0, 0.0, -sin(a), 0.0, cos(a));
		level = 0.96 + 0.04 * seed;
	}
	vec3 v = position;
	vec3 out_ = normal;
	// Beer lies level: how high it stands at this corner, along the glass.
	vec3 up = vec3(stood[0].y, stood[1].y, stood[2].y);
	float lean_ = -(up.x * v.x + up.z * v.z) / max(up.y, 0.18);
	float beer = ${f(MUG.foot)} + level * ${f(MUG.line - MUG.foot)};
	float top = clamp(beer + lean_, ${f(MUG.foot)}, ${f(MUG.high - 0.002)});
	float foam = level < 0.02 ? 0.002 : 0.005 + 0.03 * level * level;
	float crown = clamp(top + foam, 0.0, ${f(MUG.high)});
	if (aPart.x < 0.5) v.y = mix(${f(MUG.foot)}, top, aPart.y);
	else if (aPart.x < 1.5) {
		float round_ = 1.0 - dot(v.xz, v.xz) / ${f(MUG.r ** 2)};
		v.y = mix(top, crown + (level > 0.93 ? 0.014 : 0.002) * round_, aPart.y);
	}
	if (aPart.x == 3.0 && kind != ${KIND.empty}) v *= smoothstep(0.985, 1.0, saysOf(p).x);
	vMug = v;
	vMugTurn = out_;
	vFill = vec4(top, crown, level, aPart.x);
	vMugKind = aMug.y;
	vMugSeed = seed;
	placeNow = p.at + facing(foot + stood * v * size, p.heading);
	normalNow = facing(stood * out_, p.heading);
`;

/** Shared by beer and glass: the round dents all around, as a height and its slope. */
const DENTS = /* glsl */ `
varying vec3 vMug;
varying vec3 vMugTurn;
varying vec4 vFill;
flat varying float vMugKind;
flat varying float vMugSeed;
/** Which dent, and where in it: -1 to 1 across and up; z is 1 at its middle, 0 at its rim. */
vec3 dentAt(vec3 m) {
	float a = atan(m.z, m.x) / 6.28318531 * 9.0;
	float row = (m.y - 0.026) / 0.047;
	float line = floor(row);
	if (line < 0.0 || line > 2.0) return vec3(0.0);
	vec2 at = vec2(fract(a + 0.5 * mod(line, 2.0)), fract(row)) * 2.0 - 1.0;
	float far = dot(at, at);
	return vec3(at, smoothstep(1.05, 0.55, far));
}`;

export const BEER_HEAD = /* glsl */ `
${DENTS}
float beerFoam = 0.0, beerClear = 0.0, beerEmpty = 0.0;`;
export const BEER_COLOUR = /* glsl */ `
	float mugPx = max(length(fwidth(vMug)), 1e-5);
	vec3 dent = dentAt(vMug);
	float nearDent = 1.0 - smoothstep(0.004, 0.012, mugPx);
	bool pale = vMugKind > ${KIND.lemonade - 0.5};
	vec3 gold = pale ? vec3(0.8, 0.74, 0.42) : vec3(0.9, 0.585, 0.12);
	beerFoam = vFill.w > 1.5 ? step(vFill.x, vMug.y) * step(vMug.y, vFill.y) : step(0.5, vFill.w);
	beerEmpty = vFill.w > 1.5 ? step(vFill.y, vMug.y) : 0.0;
	if (vFill.w > 3.5 || (vFill.w > 1.5 && vMug.y < ${f(MUG.foot)})) beerEmpty = 1.0;
	if (beerEmpty > 0.5) {
		// The empty part of a far one: glass is a little light and mostly what is behind it.
		float grain = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
		if (grain > (vFill.w > 3.5 ? 0.72 : 0.5)) discard;
		diffuseColor.rgb = vec3(0.6, 0.63, 0.6) * (vMug.y > 0.184 ? 1.35 : 1.0);
	} else if (beerFoam > 0.5) {
		float bubbles = cityNoise(vMug.xz * 420.0 + vMug.y * 300.0) * 0.5 + cityNoise(vMug.xz * 1100.0 - vMug.y * 700.0) * 0.5;
		float close = 1.0 - smoothstep(0.0006, 0.002, mugPx);
		diffuseColor.rgb = vec3(0.9, 0.85, 0.74) * (1.0 - 0.3 * close * smoothstep(0.52, 0.8, bubbles));
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.72, 0.42), smoothstep(0.006, 0.0, vMug.y - vFill.x) * 0.6);
	} else {
		// Every dent is a lens of its own: light below, dark above, a bright line round it.
		float lens = mix(1.0, 0.62 + 0.75 * smoothstep(0.7, -0.8, dent.y + 0.35 * dent.x), dent.z * nearDent);
		float rim = 4.0 * dent.z * (1.0 - dent.z) * nearDent;
		diffuseColor.rgb = gold * lens * (1.0 - 0.42 * rim);
		// Bubbles rise in strings from the same few spots.
		float a = atan(vMug.z, vMug.x) * 9.0;
		vec2 cell = vec2(a, vMug.y * 95.0 - uTime * (0.9 + 0.5 * cityHash(vec2(floor(a), vMugSeed))) * 3.0);
		vec2 in_ = fract(cell) - 0.5;
		float here = step(0.72, cityHash(floor(cell) + vMugSeed * 31.0));
		float bead = here * smoothstep(0.16, 0.08, length(in_ * vec2(0.62, 1.0))) * (1.0 - smoothstep(0.0008, 0.0022, mugPx));
		diffuseColor.rgb += vec3(0.5, 0.42, 0.2) * bead;
		beerClear = 1.0;
	}`;
/** After the hall has lit it: what comes through the beer from behind, turned round. */
export const BEER_LIGHT = /* glsl */ `
	if (beerClear > 0.5) {
		vec3 alongside = normalize(vec3(hallRay.x, 0.0, hallRay.z));
		vec3 across = vec3(-alongside.z, 0.0, alongside.x);
		float s = clamp(dot(hallN, across), -0.98, 0.98);
		float bend = -2.0 * (asin(s) - asin(s / 1.34));
		vec3 dentN = vec3(0.0, dent.y * dent.z * nearDent * 0.8, 0.0);
		vec3 beyond = normalize(alongside * cos(bend) + across * (sin(bend) + dent.x * dent.z * nearDent * 0.7)
			+ vec3(0.0, hallRay.y * 0.7 + 0.1, 0.0) - dentN);
		vec3 seen = hallMirror(vHallAt, beyond, 0.35);
		vec3 round_ = hallShine(vHallAt, vec3(0.0, 1.0, 0.0));
		float edge = 1.0 - 0.55 * smoothstep(0.6, 1.0, abs(s));
		reflectedLight.indirectDiffuse = diffuseColor.rgb * (seen * 0.8 + round_ * 0.46) * edge;
	} else if (beerFoam > 0.5) reflectedLight.indirectDiffuse *= 1.25;`;

export const SHELL_COLOUR = /* glsl */ `
	diffuseColor = vec4(0.66, 0.71, 0.68, 0.08);`;
/** The dents bend the way the glass faces, and so what it mirrors. */
export const SHELL_NORMAL = /* glsl */ `
	vec3 dent = dentAt(vMug);
	vec3 turnAll = normalize(vMugTurn);
	if (dent.z > 0.0 && abs(turnAll.y) < 0.6 && length(vMug.xz) > ${f(MUG.r * 0.9)} && length(vMug.xz) < ${f(MUG.r * 1.06)}) {
		vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), vec3(vMug.x, 0.0, vMug.z)));
		// Hollow like a spoon.
		vec3 lean3 = (-side * dent.x + vec3(0.0, -dent.y, 0.0)) * dent.z * 0.75;
		vec3 dx = dFdx(vMug), dy = dFdy(vMug);
		vec3 ex = dFdx(-vViewPosition), ey = dFdy(-vViewPosition);
		// From the glass' own metres to the viewer's, by how both change across a pixel.
		float d11 = dot(dx, dx), d12 = dot(dx, dy), d22 = dot(dy, dy);
		float det = max(d11 * d22 - d12 * d12, 1e-18);
		float l1 = dot(lean3, dx), l2 = dot(lean3, dy);
		vec3 seen = (ex * (d22 * l1 - d12 * l2) + ey * (d11 * l2 - d12 * l1)) / det;
		normal = normalize(normal + seen);
	}`;
export const SHELL_LIGHT = /* glsl */ `
	float shellEdge = pow(1.0 - saturate(-dot(hallRay, hallN)), 3.0);
	float wetAbove = smoothstep(vFill.y - 0.002, vFill.y + 0.004, vMug.y);
	// Over the beer the glass is wet with foam that ran down.
	float lace = wetAbove * smoothstep(0.5, 0.72, cityNoise(vec2(atan(vMug.z, vMug.x) * 5.0, vMug.y * 90.0) + vMugSeed * 40.0)) * step(0.05, vFill.z);
	float glint = dot(reflectedLight.indirectSpecular, vec3(0.33));
	// Thick glass is seen by its edges: every dent has a bright one above and a dark one below, over
	// the beer as well as before it; rim, foot and handle are solid and nearly white.
	vec3 hollow = dentAt(vMug);
	float mugFar = length(vMug.xz), closeBy = 1.0 - smoothstep(0.004, 0.012, length(fwidth(vMug)));
	float ledge = 4.0 * hollow.z * (1.0 - hollow.z) * step(${f(MUG.r * 0.96)}, mugFar) * step(mugFar, ${f(MUG.r * 1.06)}) * closeBy;
	float above_ = smoothstep(-0.35, 0.5, hollow.y + 0.3 * hollow.x);
	float solid = max(smoothstep(${f(MUG.r * 1.05)}, ${f(MUG.r * 1.12)}, mugFar),
		max(smoothstep(0.183, 0.19, vMug.y), smoothstep(0.019, 0.011, vMug.y)));
	float bare = max(wetAbove, 1.0 - step(0.05, vFill.z));
	diffuseColor.a = clamp(0.07 + 0.1 * bare + 0.55 * shellEdge + 0.3 * lace * step(vMug.y, 0.19)
		+ ledge * (0.12 + 0.26 * bare) + 0.26 * solid, 0.0, 0.88);
	reflectedLight.indirectDiffuse *= (1.0 + 0.8 * lace) * mix(1.0, mix(0.22, 1.9, above_), ledge)
		* mix(1.0, 0.75 + 0.9 * shellEdge, solid);
	reflectedLight.indirectSpecular *= 1.5 / max(diffuseColor.a, 0.1);
	if (vFill.w > 2.5) {
		// Under and around it the boards are dark, with a little gold where light comes through.
		float off_ = length(vMug.xz);
		diffuseColor.a = 0.62 * pow(1.0 - smoothstep(${f(MUG.r * 0.92)}, ${f(SHADE)}, off_), 1.6);
		reflectedLight.indirectDiffuse = vec3(0.022, 0.0085, 0.001) * vFill.z;
		reflectedLight.indirectSpecular = vec3(0.0);
	}`;
