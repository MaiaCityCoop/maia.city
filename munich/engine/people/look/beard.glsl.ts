// Beards on measured skin: the shade of a shaved chin, stubble, and the dense ground under the
// tufts of measured/beard.ts. The lines are those of measured/beard-field.ts.
import { BEARD_FROM } from '../measured/beard-field';

const from = (k: number) => BEARD_FROM[k]!.toFixed(4);

export const BEARD = /* glsl */ `
/** How dense a beard is at a place: x on jaw, chin and neck, y on the upper lip. */
vec2 beardField(vec2 side, float z) {
	float back = clamp(((side.x - 0.026) / 0.038 + (z + 0.082) / 0.056) * 0.5, 0.0, 1.0);
	float top = mix(1.587, 1.648, pow(back, 1.25));
	float low = 1.512 + 0.05 * smoothstep(-0.075, -0.012, z);
	vec2 bare = (side - vec2(0.021, 1.562)) / 0.006;
	float jaw = smoothstep(top + 0.01, top - 0.022, side.y) * smoothstep(low - 0.009, low + 0.016, side.y)
		* smoothstep(0.004, -0.012, z + 0.2 * (side.y - 1.6)) * (1.0 - 0.26 * exp(-dot(bare, bare)));
	float arch = 1.6065 - 0.32 * side.x;
	float lip = smoothstep(arch + 0.0015, arch - 0.004, side.y) * smoothstep(1.581, 1.586, side.y)
		* smoothstep(0.034, 0.025, side.x) * smoothstep(-0.05, -0.07, z) * mix(0.7, 1.0, smoothstep(0.0, 0.004, side.x));
	return vec2(jaw, lip);
}
/** Beards are a little redder than the hair of the head, and grey first on the chin. */
vec3 beardHair(vec3 hair, vec3 r) {
	float own = fract(vSeed * 53.7);
	vec3 c = hair * mix(vec3(1.0), vec3(1.28, 0.98, 0.76), 0.8 * own) + 0.004;
	float chin = exp(-pow((r.y - 1.54) / 0.028, 2.0)) * smoothstep(0.05, 0.02, abs(r.x));
	float grey = smoothstep(0.62, 0.95, own) * chin * (0.55 + 0.6 * cityNoise(vec2(atan(r.x, -r.z) * 60.0, r.y * 45.0)));
	return mix(c, vec3(dot(c, vec3(0.33))) * 1.2 + 0.13, clamp(grey, 0.0, 0.8));
}
/** Shaved this morning or yesterday: the roots show through as a cool shade. */
vec3 shaved(vec3 c, vec3 hair, float at, float much) {
	// White stubble hardly shows, dark does; and it never makes a face paler than it is.
	much *= 1.0 - 0.85 * smoothstep(0.1, 0.3, dot(hair, vec3(0.33)));
	return mix(c, mix(c * vec3(0.84, 0.86, 0.9), min(hair, c), 0.16), at * at * much);
}
vec3 beardPaint(vec3 c, vec3 r, vec3 hair, float lips, float px) {
	float kind = fract(vSeed * 7.31);
	vec2 side = vec2(abs(r.x), r.y);
	// No two whiskers begin on one line: its edge wanders by some millimetres.
	float strays = 0.007 * (cityNoise(vec2(r.z * 95.0 + vSeed * 40.0, side.y * 60.0)) - 0.5) + 0.005 * (cityNoise(vec2(r.z * 420.0, side.y * 260.0)) - 0.5);
	vec2 field = beardField(side + vec2(0.0, side.x > 0.026 ? strays : 0.0), r.z);
	float at = max(field.x, field.y);
	// Whiskers close in on the corners of the mouth, so that the lower lip ends in a curve.
	float corner = 0.52 * smoothstep(0.005, 0.021, side.x);
	// The mark of the lips runs up in one point under the nose: whiskers cover that.
	corner += 0.42 * smoothstep(0.006, 0.002, side.x) * smoothstep(1.5795, 1.5835, side.y);
	if (lips > 0.0 && vLock.x > 0.0) lips *= smoothstep(0.3 + corner, 0.55 + corner, vLock.x);
	// Its lower edge is flat: the beard rounds it off.
	float rim = 1.562 + 0.011 * pow(side.x / 0.016, 2.0);
	if (vLock.x > 0.0) lips *= smoothstep(rim - 0.0008, rim + 0.0008, side.y + 0.0012 * (cityNoise(r.xy * 900.0) - 0.5));
	// It ends where the red begins: no pale line of skin between the two.
	float bare_ = (1.0 - smoothstep(0.4, 0.85, lips)) * (1.0 - thinHere);
	if (at * bare_ <= 0.0) return c;
	// Round the mouth alone, or on the lip alone: the rest is shaved.
	if (kind >= ${from(5)}) {
		c = shaved(c, hair, at * bare_, 0.55);
		at = kind >= ${from(6)} ? field.y : at * smoothstep(0.036, 0.028, side.x + 0.5 * max(1.545 - side.y, 0.0));
	}
	at *= bare_;
	hair = beardHair(hair, r);
	// Whiskers run down the cheek, and round under the chin forward.
	vec2 way = vec2(atan(r.x, -r.z) * 0.085, r.y - 0.6 * r.z);
	way.x += 0.0012 * (cityNoise(way * vec2(500.0, 260.0)) - 0.5);
	float single = strands(vec2(way.x * 1700.0, way.y * 330.0), px * 1100.0);
	float loose = strands(vec2(way.x * 560.0 + 7.0, way.y * 170.0), px * 560.0);
	float tufts = strands(vec2(way.x * 230.0, way.y * 75.0 + 3.0), px * 230.0);
	float patch_ = flesh3(r * vec3(70.0, 55.0, 70.0) + vSeed * 31.0) - 0.5;
	vec3 under = c * vec3(0.8, 0.83, 0.88);
	if (kind < ${from(2)}) {
		float much = kind < ${from(1)} ? 0.2 + 0.8 * kind : 0.62;
		return shaved(c, hair, at, much * (0.85 + 0.5 * patch_ + 0.35 * single));
	}
	if (kind < ${from(3)}) {
		float days = smoothstep(${from(2)}, ${from(3)}, kind);
		// Short whiskers stand out of the skin one by one: dots near, a shade from further off.
		float near = 1.0 - smoothstep(0.0005, 0.0016, px);
		float dots = mix(0.5, smoothstep(0.36, 0.7, flesh3(r * vec3(1900.0, 1300.0, 1900.0))), near);
		float edge = smoothstep(0.0, 0.75, at + 0.5 * patch_ * (1.0 - at));
		float full = clamp(edge * mix(0.3, 0.62, days) * (0.72 + 0.56 * dots) + 0.35 * days * single * edge, 0.0, 0.92);
		full *= 1.0 - 0.45 * smoothstep(0.12, 0.4, hair.g);
		standsOut += 0.0002 * full * dots;
		gloss = mix(gloss, 0.74, full);
		fleshy *= 1.0 - 0.6 * full;
		return mix(mix(c, min(under, c), 0.5 * edge), hair * 0.85 + 0.006, full);
	}
	// The ground of a beard: dense, with single hairs at its edge.
	// Up the cheek and before the ear it gets thinner, and from some metres on skin shines through.
	float away = smoothstep(0.0008, 0.0024, px);
	float cheek = smoothstep(1.572, 1.634, side.y) * smoothstep(0.03, 0.052, side.x);
	float close = mix(0.997, 0.9, away) * (1.0 - (kind < ${from(4)} ? 0.62 : 0.4) * cheek);
	float full = smoothstep(0.08, mix(0.6, 1.05, max(away, cheek)), at + 0.3 * patch_ + (1.1 * single + 0.7 * loose + 0.6 * tufts) * (1.25 - at)) * smoothstep(0.0, mix(0.16, 0.5, away), at);
	standsOut += full * (0.0014 * tufts + 0.0007 * loose + 0.0004 * single);
	gloss = mix(gloss, 0.97, full);
	fleshy *= 1.0 - full;
	// Where it is thin, skin lies between single hairs, and from further off half a shade.
	float thin = (1.0 - smoothstep(0.25, 0.85, at)) * smoothstep(0.034, 0.048, side.x);
	full *= mix(1.0, mix(smoothstep(0.45, 0.8, single + 0.4 * loose), 0.4, away) * smoothstep(0.0, 0.45, at), thin);
	return mix(c, hair * (0.82 + 0.16 * smoothstep(0.1, 0.4, hair.g) + 0.5 * single + 0.6 * loose + 0.7 * tufts) + 0.003, close * full);
}
`;
/** Whiskers lie among others that shade them: they catch less of the sun than locks of the head do. */
export const BEARD_LIGHT = /* glsl */ `
	if (isBeard()) {
		reflectedLight.directDiffuse *= 0.68;
		reflectedLight.directSpecular *= 0.3;
	}
`;
