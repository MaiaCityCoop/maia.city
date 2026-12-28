// Hair of the measured body (measured/hair.ts), near by: every strip is a tuft that is cut into
// strands along its length, over a closed darker layer; at its edge the skin itself has hair.
// Nothing here gets finer than the picture: strands fade into an even tone before they would.
import { BEARD_CODE } from '../measured/beard-field';
import { EDGE, STRAND } from '../measured/hair-grow';
import { GROUND, LOCKS } from '../measured/hair-locks';
import { CARDS, CARDS_LIGHT } from './cards.glsl';

/** How far down hair is painted before the ears: with men one height or another, with others as a down. */
export const STUBS = { man: [1.636, 1.655], others: 1.664 } as const;

export const STRANDS = /* glsl */ `
/** How much of a pixel hair covers; the four samples of the picture make a soft edge of it. */
float covered = 1.0;
/** How far single strands lean out of their tuft. */
float bends = 0.0;
/** How much light comes through a tuft from behind. */
float lets = 0.0;
/** Which way strands run in the plane of a corner: level, and up. */
vec2 runs = vec2(1.0, 0.0);
/** Whether this is hair of the measured body: a strip, or the layer under all strips. */
bool isTuft() { return vPaint > 0.9 && vPaint < 1.9985 && vCode % 2 == 1; }
/** Whether a tuft belongs to a beard (measured/beard.ts). */
bool isBeard() { return isTuft() && vCode >= ${BEARD_CODE}; }
${CARDS}
/** One tuft of a beard, or whatever else is hair: across it \`vLock.x\`, from its root to its tip \`vLock.y\`, which way it runs \`vLock.zw\`. */
vec3 lockPaint(vec3 hair, vec3 r, float px) {
	if ((vCode / ${STRAND.under}) % 2 == 1) return underPaint(hair, r, px);
	if (!isBeard()) return cardPaint(hair, r, px);
	runs = vLock.zw;
	float id = float(vCode / ${STRAND.id}), own = fract(id * 0.61803 + vSeed * 3.7);
	vec2 at = vec2(own > 0.5 ? vLock.x : 1.0 - vLock.x, vLock.y);
	vec4 s = painted(at, ${LOCKS.indexOf('wisps')}, dFdx(at), dFdy(at));
	// A flat strip seen from its edge would be a wire against the sky.
	vec3 level_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));
	float edge = smoothstep(0.02, 0.3, abs(dot(level_, normalize(vViewPosition))) / max(length(level_), 1e-12));
	covered = clamp((s.r * edge - 0.42) * 1.5 + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.25, at.y + 0.5 * (s.b - 0.5));
	if (covered < 0.12) discard;
	skyHere = mix(0.35, 1.0, vShade);
	lets = 0.6 * vShade;
	// Skin shines through the ground of a beard: black tufts without any of it would lie there like holes.
	float skin = 1.0 - smoothstep(0.01, 0.09, dot(hair, vec3(0.3333)));
	return strandTone(hair, s, at.y, 0.1) * (1.0 + 0.16 * (own - 0.5)) * mix(0.5 + 0.3 * skin, 1.0, vShade) + 0.004 + skin * vec3(0.034, 0.021, 0.015);
}
/** Hair as it comes out of the skin: single strokes first, then more, then all of it; \`burns\` is how
 * much of it goes on before the ears. */
vec3 rooted(vec3 c, vec3 r, vec3 hair, float scalp, float burns, float px) {
	float round_ = atan(r.x, -r.z) * 0.09, near = 1.0 - smoothstep(0.0006, 0.002, px);
	float uneven = 0.011 * (cityNoise(vec2(round_ * 60.0 + vSeed * 30.0, 3.0)) - 0.5) + 0.005 * (cityNoise(vec2(round_ * 260.0, vSeed * 70.0)) - 0.5);
	float in_ = (scalp - 0.5) * 0.12 + uneven;
	// Down the nape it thins out over two fingers.
	in_ *= 1.0 - 0.5 * smoothstep(0.02, 0.045, r.z) * (1.0 - smoothstep(1.6, 1.64, r.y));
	// Before the ears it goes on: with men to the middle of the ear, with others as a down.
	float ends = burns > 0.5 ? mix(${STUBS.man[0].toFixed(3)}, ${STUBS.man[1].toFixed(3)}, fract(vSeed * 41.3)) : ${STUBS.others.toFixed(3)};
	float burn = min(min(r.z + 0.04 - 0.35 * max(1.69 - r.y, 0.0), 1.2 * (r.y - ends)), 4.0 * (-0.011 - r.z)) + uneven;
	burn = min(burn, 0.02 * smoothstep(0.045, 0.058, abs(r.x)) - 0.004);
	float grows = max(smoothstep(-0.004, ${(EDGE.skin - 0.004).toFixed(4)}, in_), burns * smoothstep(-0.003, 0.012, burn));
	if (grows <= 0.0) return c;
	vec2 at = vec2(round_ + 0.004 * (cityNoise(vec2(round_ * 150.0, r.y * 90.0)) - 0.5), length(vec2(r.y, r.z)));
	float single = 0.6 * strands(vec2(at.x * 1500.0, r.y * 95.0 - r.z * 60.0), px * 800.0) + strands(vec2(at.x * 560.0, r.y * 60.0 - r.z * 50.0), px * 330.0);
	float full = clamp(grows * 1.9 - 0.55 + 1.5 * single * (1.0 - 0.5 * grows), 0.0, 1.0) * smoothstep(0.0, 0.12, grows);
	gloss = mix(gloss, 0.95, full);
	fleshy *= 1.0 - full;
	// The same strands as on the ground, a little paler where hair is fair: skin gets less light.
	vec2 round2 = 1.0 / vec2(${GROUND.wide.toFixed(4)}, ${GROUND.tall.toFixed(4)});
	vec4 s = painted(vec2(at.x, r.y - 0.7 * r.z) * round2, ${LOCKS.indexOf('ground')}, vec2(px, 0.0) * round2, vec2(0.0, px) * round2);
	vec3 own = hair * (2.0 * s.g) * mix(0.72, 1.06, smoothstep(0.1, 0.8, s.b)) * (1.0 + 0.3 * smoothstep(0.15, 0.5, hair.g));
	return mix(c, own + 0.003, 0.96 * full);
}
`;

/** Light on strands: a narrow pale band, a broad one in the colour of the hair, both broken up from
 * tuft to tuft, and what shines through at the rim when the sun is behind. */
export const STRANDS_LIGHT = /* glsl */ `
	if (hairy > 0.5 && isTuft() && !isBeard()) {
${CARDS_LIGHT}
	} else if (hairy > 0.5 && isTuft()) {
		vec3 level = cross(upHere, normal);
		level /= max(length(level), 1e-4);
		vec3 strand = normalize(runs.x * level + runs.y * cross(normal, level) + 1e-5);
		vec3 seen = normalize(vViewPosition);
		float tuft = fract(float(vCode / ${STRAND.id}) * 0.61803 + vSeed * 3.7) - 0.5;
		strand = normalize(strand + normal * (0.2 * tuft + bends));
		vec3 through = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), 0.02);
		#if NUM_DIR_LIGHTS > 0
			vec3 to_ = directLight.direction, half_ = normalize(seen + to_);
			float a_ = dot(normalize(strand - 0.07 * normal), half_), b_ = dot(normalize(strand + 0.14 * normal), half_);
			float faces = smoothstep(-0.15, 0.6, dot(normal, to_));
			float narrow = pow(max(1.0 - a_ * a_, 0.0), 70.0), broad = pow(max(1.0 - b_ * b_, 0.0), 11.0);
			// Light goes on through hair: its shaded side is never black.
			float falls = dot(normal, to_);
			reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * 0.3183 * skyHere * max((falls + 0.45) / 1.45 - max(falls, 0.0), 0.0);
			// Through the middle of a head no sun comes, only through its thin rim.
			float behind = pow(max(dot(-seen, to_), 0.0), 5.0), rim = pow(1.0 - min(abs(dot(normal, seen)), 1.0), 2.5);
			reflectedLight.directSpecular = directLight.color * skyHere * (faces * (0.02 * narrow + 0.16 * broad * (diffuseColor.rgb + 0.01))
				+ behind * lets * mix(0.05, 0.42, rim) * through * (diffuseColor.rgb + 0.02));
		#endif
		float up_ = dot(normalize(strand + 0.08 * normal), normalize(seen + upHere));
		reflectedLight.indirectSpecular = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02))
			* ((diffuseColor.rgb + 0.01) * 0.45 * pow(max(1.0 - up_ * up_, 0.0), 7.0) + 0.022 * pow(max(1.0 - up_ * up_, 0.0), 24.0));
	} else`;
