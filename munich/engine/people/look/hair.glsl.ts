// Hair, near by: skins over one another (models/volume.ts), cut into strands that follow the way
// hair is combed. A skin further out has more gaps, so one looks into the hair and its outline is
// soft. Further off the cuts fade before they are finer than the picture.
import { HEM } from '../models/volume';
import { COMB_MARK } from '../models/paint';
import { STRANDS, STRANDS_LIGHT } from './strands.glsl';

const part = (mark: number, many: number) => `(vCode / ${mark}) % ${many}`;

export const HAIR = /* glsl */ `
/** 1 on hair, and how the place across the strands changes from pixel to pixel. */
float hairy = 0.0;
vec2 acrossLean = vec2(0.0);
/** One layer of strands; it fades before it gets finer than the picture. */
float strands(vec2 at, float px) {
	return (cityNoise(at) - 0.5) * (1.0 - smoothstep(0.28, 0.85, px));
}
vec3 greyed(vec3 hair, float strand) {
	// Grey hair is white and dark hair side by side.
	float grey = 1.0 - smoothstep(0.02, 0.09, max(hair.r - hair.b, 0.0) / max(hair.r, 0.01) * 0.3);
	float pale = step(0.08, hair.r) * grey;
	return hair * mix(1.0, 0.8 + 0.5 * smoothstep(-0.3, 0.3, strand), pale * 0.8);
}
/** Where on its strand a point of the hair lies: across and along, in metres. */
vec2 combedAt(vec3 r, int kind, float side) {
	if (kind == 2) {
		// From the parting to both sides, and round the whorl at its end.
		float x = r.x - 0.03 * side, back = r.z - 0.045;
		float far = back > 0.0 ? length(vec2(x, back)) : abs(x);
		// On the forehead all lies equally far ahead: there the height tells strands apart.
		float low_ = 0.6 * max(1.75 - r.y, 0.0) * smoothstep(-0.02, -0.08, r.z);
		float at = back > 0.0 ? atan(x, back) * 0.085 : sign(x) * (0.1335 - back + low_);
		// Beside the face it hangs, and the edge that looks ahead has its strands side by side too.
		at += sign(x) * 0.9 * (abs(r.x) - 0.08) * smoothstep(1.7, 1.64, r.y);
		return vec2(at, far + 1.76 - r.y);
	}
	if (kind == 3) {
		// From the forehead back, over the ears in a bow.
		float x = max(abs(r.x) - 0.04, 0.0), z = r.z + 0.075;
		return vec2(sign(r.x) * (min(abs(r.x), 0.04) + 0.085 * atan(x, max(z, 0.001))), length(vec2(x, z)) + 1.76 - r.y);
	}
	if (kind == 4) return vec2(atan(r.x, r.y - 1.665) * 0.085, r.z);
	if (kind == 5) return vec2(atan(r.x, r.z - 0.13) * 0.026, 1.7 - r.y);
	if (kind == 6) return vec2(length(r.xy - vec2(0.0, r.y > 1.68 ? 1.735 : 1.625)) + 0.35 * r.z, atan(r.x, r.y - 1.7) * 0.03);
	// Every way from the whorl.
	return vec2(atan(r.x, 0.03 - r.z) * 0.085, length(vec2(r.x, r.z - 0.03)) + 1.76 - r.y);
}
/** What is combed and cut: the skins of a head of hair, from the scalp outward. */
vec3 capPaint(vec3 hair, vec3 r, float px) {
	int kind = ${part(COMB_MARK.kind, 8)};
	float layer = float(${part(COMB_MARK.shell, 4)}) / 3.0, curl = float(${part(COMB_MARK.curl, 4)}) / 3.0;
	vec2 at = combedAt(r, kind, float(${part(COMB_MARK.part, 4)}) - 1.0);
	float own = vSeed * 40.0;
	// Strands never run quite side by side, and wavy ones less.
	at.x += (cityNoise(vec2(at.x * 30.0 + own, at.y * 12.0)) - 0.5) * (0.007 + 0.005 * curl);
	at.x += curl * 0.003 * sin(at.y * 95.0 + 3.0 * cityNoise(vec2(at.x * 30.0, own)));
	acrossLean = vec2(dFdx(at.x), dFdy(at.x));
	float pa = max(length(acrossLean), 0.3 * px);
	// Short hair ends every few centimetres, long hair runs on.
	float cut_ = kind == 1 ? 3.2 : 1.0;
	float locks = strands(vec2(at.x * 130.0 + own, at.y * 9.0 * cut_), pa * 130.0);
	float mid = strands(vec2(at.x * 420.0, at.y * 13.0 * cut_ + own), pa * 420.0);
	float fine = strands(vec2(at.x * 1300.0, at.y * 17.0), pa * 1300.0);
	if (curl > 0.8) locks += 0.7 * strands(vec2(at.x * 90.0, at.y * 70.0), pa * 90.0);
	// Whole tufts end at their own height, or a fringe is cut with a ruler.
	float tuft = (cityNoise(vec2(at.x * 46.0 + own, own)) - 0.5) * (kind == 1 ? mix(0.15, 0.75, smoothstep(-0.02, -0.07, r.z)) : 0.2);
	float hem = clamp((1.0 - vShade) / ${(1 - HEM).toFixed(2)}, 0.0, 1.0);
	// Where hair thins out slowly, as on a shorn nape, the same noise would cut long slits.
	float steep = clamp(fwidth(hem) / max(px, 1e-5) / 50.0, 0.22, 1.0);
	// How high the hair stands here, against how high this skin lies. Long hair lies closer.
	float high = 0.7 + (kind == 2 || kind == 5 ? 0.55 : 0.8) * locks + 0.55 * mid + 0.4 * fine;
	if (layer > 0.01 && layer * 0.92 > high - 0.75 * hem) discard;
	// At the hairline single hairs come first, more and more of them, then skin no longer shows.
	float dim = smoothstep(0.0015, 0.005, px);
	if (hem > mix(0.55, 0.99, dim) + steep * (tuft * (1.0 - 0.6 * dim) + (kind > 2 ? 0.45 : 1.0) * (0.4 * locks + 0.7 * mid)) + mix(0.6, 1.3, steep) * fine) discard;
	standsOut = locks * 0.0026 + mid * 0.0007 + fine * 0.0003;
	hairy = 1.0;
	// Deep between the strands it is dark, less in fair hair, which lets light through; tips are
	// paler than roots.
	float deep = mix(mix(0.6, 0.8, smoothstep(0.06, 0.3, hair.r)), 1.0, smoothstep(0.0, 0.7, layer + 0.35 * mid + 0.2 * locks + 0.22));
	vec3 c = (greyed(hair, mid + fine) * 0.97 + 0.006) * deep * (1.0 + 0.16 * locks + 0.27 * mid + 0.55 * fine);
	c *= mix(vec3(0.9), vec3(1.12, 1.08, 1.02), smoothstep(0.02, 0.3, at.y));
	if (!gl_FrontFacing) {
		// Its inside: hardly any sky gets there behind the neck. At the temples hair is thin, and the
		// light it lets through is warm.
		float thin = smoothstep(1.56, 1.65, r.y);
		c *= mix(vec3(1.1, 1.0, 0.86), vec3(1.3, 1.22, 1.1), thin);
		skyHere = min(skyHere, mix(0.55, 0.9, thin));
		hairy = 0.0;
	}
	// What hangs before the forehead or on the shoulders keeps its colour to the end.
	// Elsewhere it thins out into the skin; from some metres on that is all one sees of its edge.
	float into = smoothstep(mix(0.2, 0.0, dim), mix(0.8, 0.9, dim), hem);
	return mix(c, vUnder * mix(0.8, 0.62 + 0.26 * into, dim), (kind == 1 ? mix(0.4, 0.9, dim) : 1.0) * smoothstep(1.52, 1.6, r.y) * mix(0.5, 0.95, dim) * into);
}
${STRANDS}`;

/** Hair shines across its strands: a band of light that runs round the head, not a spot. */
export const HAIR_LIGHT = /* glsl */ `
${STRANDS_LIGHT}
	if (hairy > 0.5) {
		vec3 stepX = dFdx(-vViewPosition), stepY = dFdy(-vViewPosition);
		vec3 leanX = cross(stepY, normal), leanY = cross(normal, stepX);
		vec3 strand = cross(normal, acrossLean.x * leanX + acrossLean.y * leanY);
		strand /= max(length(strand), 1e-12);
		vec3 seen = normalize(vViewPosition);
		#if NUM_DIR_LIGHTS > 0
			float along_ = dot(strand, normalize(seen + directLight.direction));
			float lean_ = along_ + 0.13;
			float band = 0.013 * pow(max(1.0 - along_ * along_, 0.0), 45.0);
			float broad = 0.2 * pow(max(1.0 - lean_ * lean_, 0.0), 14.0);
			float faces = smoothstep(-0.1, 0.5, dot(normal, directLight.direction));
			reflectedLight.directSpecular = directLight.color * faces * (band + broad * (diffuseColor.rgb + 0.008));
		#endif
		float up_ = dot(strand, normalize(seen + upHere));
		reflectedLight.indirectSpecular += reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02))
			* (diffuseColor.rgb + 0.008) * 0.12 * pow(max(1.0 - up_ * up_, 0.0), 10.0);
	}
`;
