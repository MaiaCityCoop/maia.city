// The small wet and hairy things of a measured face, which knows itself where they are: the rims
// of the lids, lashes, the ball between them, the hollow of the mouth with its teeth, the brows.
import { OVER_BALL } from '../measured/lids';
import { EYE } from '../models/grow/face';
import { FACE_MARK } from '../models/paint';

const n = (v: number) => v.toFixed(5);

export const SIGHT = /* glsl */ `
/** The rim of a lid: skin outside, a pink wet line where it lies on the ball, red flesh to the nose. */
vec3 rimPaint(vec3 skin, vec3 r) {
	bool upper = (vCode / ${FACE_MARK.lid}) % 2 == 1;
	float in_ = 1.0 - vShade, x = abs(r.x) - ${n(EYE[0])};
	float corner = smoothstep(-0.0062, -0.0088, x);
	vec3 pink = mix(skin * vec3(0.95, 0.66, 0.6), vec3(0.36, 0.17, 0.14), 0.45);
	vec3 c = mix(skin * vec3(0.92, 0.74, 0.7), pink, smoothstep(0.1, 0.55, in_));
	c = mix(c, vec3(0.34, 0.12, 0.1), corner * smoothstep(0.2, 0.7, in_));
	// To the temple the white goes on behind the lids, in their shade.
	c = mix(c, vec3(0.3, 0.2, 0.17), smoothstep(0.0075, 0.0105, x) * smoothstep(0.15, 0.6, in_));
	// Under the upper lid lies its shade, along the lower one a line of water that shines.
	c *= upper ? mix(0.62, 0.3, in_) : mix(1.0, 0.72, smoothstep(0.55, 1.0, in_));
	gloss = mix(0.5, 0.16, smoothstep(0.35, 0.8, in_));
	skyHere = upper ? 0.55 : 0.88;
	fleshy = 1.0;
	return c;
}
/** Single lashes near by, a soft dark line further off; they end in points of unequal length. */
vec3 lashPaint(vec3 r, vec3 hair, bool man, float px) {
	bool upper = (vCode / ${FACE_MARK.lid}) % 2 == 1;
	float along = 1.0 - vShade, x = abs(r.x) - ${n(EYE[0])};
	float many = upper ? 1150.0 : 760.0;
	// They leave the lid in tufts of two or three, a little crosswise.
	float at = x * many + along * (2.2 * (cityHash(vec2(floor(x * many / 2.5), 3.0)) - 0.5)) + 40.0;
	float own = cityHash(vec2(floor(at), 7.0)), single = abs(fract(at) - 0.5) * 2.0;
	float long_ = (upper ? 0.45 : 0.4) + 0.55 * own;
	// None is thicker than a tenth of a millimetre; where they are rooted they make one dark line.
	float left = max(1.0 - along / long_, 0.0), thick = (upper ? 0.3 : 0.2) * left, blur = clamp(px * many * 0.9, 0.12, 0.9);
	float hairs = smoothstep(thick + blur, thick - blur, single) * step(along, long_);
	float soft_ = (upper ? 0.42 : 0.16) * smoothstep(0.85, 0.0, along);
	float root = upper ? smoothstep(0.2, 0.05, along) * smoothstep(-0.013, -0.002, x) : 0.0;
	covered = max(mix(soft_, hairs, 1.0 - smoothstep(0.0002, 0.0006, px)), root) * (man ? 0.7 : 0.9);
	if (covered < 0.06) discard;
	fleshy = 0.0;
	gloss = 0.7;
	return mix(vec3(0.02, 0.014, 0.012), hair * 0.5, man ? 0.6 : 0.35);
}
/** Behind the lips: gums and tongue in the dark, and teeth with a line between each and the next. */
vec3 mouthPaint(vec3 r) {
	fleshy = 0.0;
	if (vLock.x > 0.5) {
		float x = abs(r.x), gap = 1.0;
		gap = min(gap, min(min(abs(x), abs(x - 0.0078)), min(abs(x - 0.0136), abs(x - 0.0198))) / 0.0006);
		gloss = 0.22;
		skyHere = vShade;
		return vec3(0.5, 0.43, 0.34) * (0.55 + 0.45 * smoothstep(0.0, 1.0, gap));
	}
	gloss = 0.45;
	skyHere = vShade * vShade;
	return mix(vec3(0.02, 0.006, 0.005), vec3(0.3, 0.1, 0.085), vShade);
}
/** An eyeball: white that is not white, iris, pupil, and the shade of the lid that hangs over it. */
vec3 ballPaint(vec3 r) {
	// Eyes rest on a thing for a second or two and jump to the next.
	float beat = floor(uTime / 1.7 + vSeed * 40.0);
	vec2 look = vec2(0.002, 0.0008) * (vec2(cityHash(vec2(beat, vSeed)), cityHash(vec2(vSeed, beat))) - 0.5);
	float side = r.x > 0.0 ? 1.0 : -1.0;
	vec2 at = vec2(r.x - ${n(EYE[0])} * side, r.y - ${n(EYE[1])} + 0.0013) - look;
	// Both look at one thing a few metres off, so they turn in a little.
	at.x += 0.0003 * side;
	float d = length(at), kind = fract(vSeed * 3.77), turn = atan(at.y, at.x);
	// Under the paint of an eye lies the skin: fair people have light eyes, dark ones hardly ever.
	vec3 iris = kind < 0.42 || vUnder.g < 0.24 ? vec3(0.075, 0.036, 0.016) : kind < 0.76 ? vec3(0.12, 0.18, 0.225)
		: kind < 0.9 ? vec3(0.115, 0.115, 0.055) : vec3(0.16, 0.17, 0.165);
	float rays = 0.7 + 0.6 * cityNoise(vec2(turn * 13.0 + 50.0, d * 300.0 + vSeed * 9.0));
	iris *= rays * mix(1.25, 0.9, smoothstep(0.002, 0.0045, d));
	// Round the pupil light eyes are a little brown.
	iris = mix(iris, vec3(0.13, 0.075, 0.03), 0.4 * smoothstep(0.0032, 0.0021, d) * step(0.42, kind));
	float rim = smoothstep(0.0058, 0.0125, abs(at.x));
	vec3 c = mix(vec3(0.47, 0.425, 0.395), vec3(0.4, 0.25, 0.21), rim) * (1.0 - 0.2 * rim);
	c = mix(c, iris, smoothstep(0.0056, 0.0050, d));
	c *= 1.0 - 0.6 * smoothstep(0.0041, 0.0052, d) * smoothstep(0.0061, 0.0053, d);
	c = mix(c, vec3(0.004), smoothstep(0.0021, 0.0017, d));
	// The sky in it: one soft light, high on the side it comes from.
	vec2 lit_ = (at - vec2(-0.0014, 0.0017)) / vec2(0.0010, 0.0008);
	c += 0.55 * exp(-dot(lit_, lit_) * 1.6);
	gloss = 0.07;
	float under = vLock.x * ${n(OVER_BALL)}, over_ = vLock.y * ${n(OVER_BALL)};
	return c * mix(0.26, 1.0, smoothstep(-0.0005, 0.0042, under)) * mix(0.7, 1.0, smoothstep(0.0, 0.0014, over_));
}
/**
 * Hairs of the brow, everybody's own: thick or thin, flat or bowed, near the nose or far from it.
 * They stand up at its root, lean outwards in the middle and lie along it at the tail. Near by each
 * of them is drawn, from its root to its point; a few steps off they are one soft shape.
 */
float ownBrow(vec3 r, float dot_, bool man, bool old, bool child) {
	vec4 own = fract(vSeed * vec4(23.7, 61.3, 37.1, 87.9)) - 0.5;
	float x = abs(r.x), from = 0.0118 + 0.0045 * own.x, to = 0.0525 + 0.005 * own.w;
	if (x > to + 0.004 || x < from - 0.004 || abs(r.y - 1.671) > 0.018) return 0.0;
	// Up to the bow, two thirds of the way out, then down to the temple.
	float peak = 0.64 + 0.16 * own.z, bow = (man ? 0.0032 : 0.0042) + 0.004 * own.y, falls = 0.0046 + 0.004 * own.x;
	float level = 1.6685 + (man ? 0.0 : 0.0014) + 0.0022 * own.w + 0.0006 * sign(r.x) * own.z;
	float broad = (man ? 0.0040 : 0.0033) * (1.0 + 0.7 * own.z + (old && man ? 0.25 : 0.0)) * (child ? 0.8 : 1.0);
	float full = (0.92 + 0.3 * own.y) * (child ? 0.65 : 1.0) * (man ? 1.0 : 0.86);
	#define BROW_AT(t) (level + ((t) < peak ? bow * sin(1.5708 * (t) / peak) : bow - falls * pow(((t) - peak) / (1.0 - peak), 1.5)))
	#define BROW_WIDE(t) (broad * (0.6 + 0.4 * smoothstep(0.0, 0.2, t)) * (1.0 - 0.72 * smoothstep(0.45, 1.0, t)))
	float t = clamp((x - from) / (to - from), 0.0, 1.0), wide = BROW_WIDE(t);
	float off = (r.y - BROW_AT(t)) / max(wide, 0.3 * dot_);
	float ends = smoothstep(-0.02, 0.16, (x - from) / (to - from)) * smoothstep(1.03, 0.84, (x - from) / (to - from));
	// Its edges are uneven, and near the nose skin shows between the first hairs.
	float loose = strands(vec2(x * 330.0 - (r.y - level) * 260.0, r.y * 170.0 + own.y * 40.0), dot_ * 330.0) + 0.5 * strands(vec2(x * 900.0 - (r.y - level) * 500.0, r.y * 260.0), dot_ * 900.0);
	float shape = clamp(1.0 - smoothstep(0.25, 1.35, abs(off + 0.25 * own.x) + 0.5 * loose) + 0.22 * loose, 0.0, 1.0)
		* ends * full * min(1.0, wide / (0.3 * dot_ + 1e-5)) * mix(0.72, 1.0, smoothstep(0.0, 0.3, t));
	float fine = 1.0 - smoothstep(0.00028, 0.0006, dot_);
	if (fine <= 0.0) return 0.85 * shape;
	const float STEP = 0.00036;
	float hairs = 0.0, cell = floor((x - from) / STEP);
	for (int k = -20; k < 4; k++) {
		float i = cell + float(k), a = cityHash(vec2(i, vSeed * 91.0 + sign(r.x))), b = cityHash(vec2(i + 0.5, vSeed * 57.0 - sign(r.x)));
		vec2 root = vec2(from + (i + a) * STEP, 0.0);
		float s = (root.x - from) / (to - from);
		if (s < -0.04 || s > 0.97) continue;
		root.y = BROW_AT(max(s, 0.0)) + BROW_WIDE(max(s, 0.0)) * (1.55 * b - 0.95);
		// Those that grow above the middle lean down over those from below.
		float lean = mix(1.32, 0.42, smoothstep(0.0, 0.35, s)) - 0.62 * smoothstep(0.45, 1.0, s) - (b > 0.62 ? 0.75 * smoothstep(0.1, 0.35, s) : 0.0) + 0.3 * (a - 0.5);
		float long_ = 0.0064 * (0.7 + 0.5 * a) * (child ? 0.8 : 1.0);
		vec2 way = vec2(cos(lean), sin(lean)), d = vec2(x, r.y) - root;
		float u = dot(d, way) / long_;
		if (u < 0.0 || u > 1.0) continue;
		float side = abs(dot(d, vec2(-way.y, way.x)) + 0.16 * long_ * u * u);
		float thick = 0.00011 * (1.0 - 0.75 * u);
		hairs += min(thick / (0.5 * dot_ + 1e-6), 1.0) * smoothstep(thick + 0.6 * dot_, max(thick - 0.4 * dot_, 0.0), side);
	}
	return mix(0.85 * shape, clamp(0.5 * shape + 0.42 * full * hairs, 0.0, 1.0), fine);
}
`;
