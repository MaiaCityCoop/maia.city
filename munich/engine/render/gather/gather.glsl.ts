// The gathering itself. Every pixel of the screen keeps what it has seen so far and how much that
// is worth. In each frame the nearest drawn pixel, which has looked a little beside it, is laid to
// that: much if it looked close by, hardly at all if it looked past it.
import { ENLARGED } from '../enlarge';
import { CLIP_GLSL } from './clip';
import { FLOWS, LOST, WAYS } from './movers';

/** What the film writes for it into the picture's fourth number: which of the five pixels around is
 * nearest to the eye, and who moves there (movers.ts). Whatever moves in front of something else
 * takes its rim along with it. But on a wall or a road the pixel's own depth is the right one: there
 * the depth grows to one side by as much as it falls to the other, and at a rim it does not. */
export const MARK_GLSL = /* glsl */ `
		uniform highp sampler2D tDepth;
		float nearest(sampler2D lit) {
			ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(tDepth, 0) - 1, best = p;
			float own = texelFetch(tDepth, p, 0).r, least = own, which = 0.0;
			for (int i = 0; i < 2; i++) {
				ivec2 o = i == 0 ? ivec2(0, 1) : ivec2(1, 0), a = min(p + o, last), b = max(p - o, 0);
				float one = texelFetch(tDepth, a, 0).r, other = texelFetch(tDepth, b, 0).r;
				if (one < least && own - one > 2.0 * abs(other - own)) { least = one; which = float(2 * i + 1); best = a; }
				if (other < least && own - other > 2.0 * abs(one - own)) { least = other; which = float(2 * i + 2); best = b; }
			}
			// Whoever is behind a drop of rain (GLIMPSE) stays unknown.
			float told = texelFetch(lit, p, 0).a;
			if (told >= ${2 * WAYS}.0) return ${LOST}.0 / 255.0;
			if (which > 0.0) told = texelFetch(lit, best, 0).a;
			float mover = told < -1.0 ? ${FLOWS}.0 : max(floor(told * 0.5), 0.0);
			return (which * ${WAYS}.0 + (mover < ${WAYS}.0 ? mover : 0.0)) / 255.0;
		}`;

/** What the past is worth is kept in the picture's fourth number: below a half for all that stands,
 * above APART for whoever moves. So nobody takes the other's past for their own, or a tram would
 * leave its light on the wall behind it, and a leg that swings would show the ground. */
const APART = 0.6;
export const KEPT_GLSL = /* glsl */ `
float keep(float worth, bool moves) {
	return moves ? ${APART} + ${1 - APART} * min(worth * MOST / (MOVES + 1.0), 1.0) : worth * 0.5;
}
float kept(float a, bool moves) {
	if (moves) return max(a - ${APART}, 0.0) / ${1 - APART} * (MOVES + 1.0) / MOST;
	return a > 0.55 ? 0.0 : a * 2.0;
}`;

/** The last picture between its pixels, by the curve of Catmull and Rom: looked up straight it would
 * get softer with every step. Five looks instead of sixteen; the corners hardly count. They also
 * say between which colours it lay around there. */
const WAS = /* glsl */ `
vec3 wasN = vec3(0.0), wasS = vec3(0.0), wasE = vec3(0.0), wasW = vec3(0.0);
float around = 0.0;
/** Whether it is asked for whoever moves. */
bool moves = false;
float past(float a, float m, vec4 beside) {
	around = (kept(beside.x, moves) + kept(beside.y, moves) + kept(beside.z, moves) + kept(beside.w, moves)) * 0.25;
	// One of the other kind among them, and the colour is theirs as well.
	float top = max(m, max(max(beside.x, beside.y), max(beside.z, beside.w)));
	if (moves ? m > 0.55 : top < 0.55) return kept(a, moves);
	return around = 0.0;
}
vec4 between(vec2 uv) {
	vec2 at = uv * uOut, middle = floor(at - 0.5) + 0.5, f = at - middle;
	vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
	vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
	vec2 w12 = w1 + w2, one = 1.0 / uOut;
	vec2 a = (middle - 1.0) * one, b = (middle + w2 / w12) * one, c = (middle + 2.0) * one;
	vec4 m = textureLod(tWas, b, 0.0), s = textureLod(tWas, vec2(b.x, a.y), 0.0);
	vec4 w = textureLod(tWas, vec2(a.x, b.y), 0.0), e = textureLod(tWas, vec2(c.x, b.y), 0.0);
	vec4 n = textureLod(tWas, vec2(b.x, c.y), 0.0);
	wasN = split(n.rgb); wasS = split(s.rgb); wasE = split(e.rgb); wasW = split(w.rgb);
	vec4 sum = m * (w12.x * w12.y) + s * (w12.x * w0.y) + w * (w0.x * w12.y) + e * (w3.x * w12.y)
		+ n * (w12.x * w3.y);
	sum /= w12.x * w12.y + w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x);
	return vec4(sum.rgb, past(sum.a, m.a, vec4(n.a, s.a, e.a, w.a)));
}
/** The same where nothing has moved: the very pixel, and the four around it. */
vec4 same(ivec2 p) {
	ivec2 last = ivec2(uOut) - 1;
	vec4 m = texelFetch(tWas, p, 0);
	vec4 n = texelFetch(tWas, min(p + ivec2(0, 2), last), 0), s = texelFetch(tWas, max(p - ivec2(0, 2), 0), 0);
	vec4 e = texelFetch(tWas, min(p + ivec2(2, 0), last), 0), w = texelFetch(tWas, max(p - ivec2(2, 0), 0), 0);
	wasN = split(n.rgb); wasS = split(s.rgb); wasE = split(e.rgb); wasW = split(w.rgb);
	return vec4(m.rgb, past(m.a, m.a, vec4(n.a, s.a, e.a, w.a)));
}`;

/** What the past is still worth where this frame shows something else; `wire`: how much that looks
 * like a thin thing it has looked past. Plain numbers only: the gate runs these very lines. */
export const STAYS_GLSL = /* glsl */ `
float stays(float held, float gone, float wire, float known) {
	// Half of all frames look past a thin bar. Between places that have long been known it has not
	// gone because of that, or it would come and go for as long as one looks at it.
	float wears = mix(WEARS, STANDS, known);
	return held * mix(1.0, LEFT, gone * (1.0 - wire)) * mix(1.0, wears, gone * wire);
}`;

/** Whether the past of somebody quick went along with them. At an edge that did, one of the five
 * pixels around may have changed sides (`shift`, of how far they lie apart, `spread`). What one sees
 * through a pane goes its own way, and there nearly all of them have. */
export const ALONG_GLSL = /* glsl */ `
float along(float shift, float spread) {
	return 1.0 - smoothstep(ASTRAY, 1.5 * ASTRAY, shift / max(spread, 0.02));
}`;

export const GATHER_GLSL = /* glsl */ `
const int LOST = ${LOST};
uniform sampler2D tFlat, tWas;
uniform highp sampler2D tDepth;
uniform vec2 uDrawn, uNudge, uOut, uDeep;
/** The ways back: that of the city first, then those of whoever moves by themselves. */
uniform highp mat3 uTurn[${WAYS}];
uniform highp vec3 uStep[${WAYS}];
uniform bool uStill;
/** Most that the past may be worth in this frame; 0 begins anew. */
uniform float uTrust;
uniform float uTurnOf;
${CLIP_GLSL}
${ENLARGED}
${KEPT_GLSL}
${WAS}
${STAYS_GLSL}
${ALONG_GLSL}
/** What a pixel is worth to a spot so far away, in pixels of the screen. */
float worth(vec2 off) { return exp(-TIGHT * dot(off, off)); }
float most(vec3 v) { return max(v.x, max(v.y, v.z)); }
void main() {
	vec2 at = vUv * uDrawn + uNudge, home = floor(at), off = home + 0.5 - at;
	ivec2 last = ivec2(uDrawn) - 1, p = clamp(ivec2(home), ivec2(0), last);
	vec4 mark = texelFetch(tFlat, p, 0);
	vec4 n4 = texelFetch(tFlat, min(p + ivec2(0, 1), last), 0), s4 = texelFetch(tFlat, max(p - ivec2(0, 1), 0), 0);
	vec4 e4 = texelFetch(tFlat, min(p + ivec2(1, 0), last), 0), w4 = texelFetch(tFlat, max(p - ivec2(1, 0), 0), 0);
	vec3 c = split(mark.rgb), n = split(n4.rgb), s = split(s4.rgb), e = split(e4.rgb), w = split(w4.rgb);
	// This frame alone, as well as five pixels can say it.
	vec4 far = exp(-SOFT * vec4(off.x * off.x + (off.y + vec2(1.0, -1.0)) * (off.y + vec2(1.0, -1.0)),
		off.y * off.y + (off.x + vec2(1.0, -1.0)) * (off.x + vec2(1.0, -1.0))));
	float own = exp(-SOFT * dot(off, off));
	vec3 alone = (c * own + n * far.x + s * far.y + e * far.z + w * far.w)
		/ (own + far.x + far.y + far.z + far.w);
	float weight = worth(off * uOut / uDrawn);
	int code = int(mark.a * 255.0 + 0.5), which = code / ${WAYS}, who = code % ${WAYS};
	bool flows = who == ${FLOWS};
	if (flows) who = 0;
	float hurry = 0.0, trust = min(uTrust, who > 0 ? MOVES : flows ? FLOWING : MOST);
	// At the rim of whoever moves the ground behind them has another way back than they have; and on
	// their own side of it a leg that swings is laid to what was ground a moment ago.
	ivec4 codes = ivec4(vec4(n4.a, s4.a, e4.a, w4.a) * 255.0 + 0.5), whose = codes % ${WAYS} % ${FLOWS};
	bool rim = (which > 0 && min(min(whose.x, whose.y), min(whose.z, whose.w)) == 0)
		|| any(equal(codes / ${WAYS}, ivec4(2, 1, 4, 3)));
	if (who == LOST || (who > 0 && rim)) trust = 0.0;
	vec4 was = vec4(0.0);
	moves = who > 0 && who != LOST;
	if (trust > 0.0) {
		if (uStill && who == 0) was = same(ivec2(gl_FragCoord.xy));
		else {
			ivec2 o = which == 1 ? ivec2(0, 1) : which == 2 ? ivec2(0, -1) : which == 3 ? ivec2(1, 0)
				: which == 4 ? ivec2(-1, 0) : ivec2(0);
			float near = uDeep.x + uDeep.y * texelFetch(tDepth, clamp(p + o, ivec2(0), last), 0).r;
			vec3 there = uTurn[who] * vec3(vUv * 2.0 - 1.0, 1.0) + uStep[who] * near;
			vec2 uv = there.xy / there.z * 0.5 + 0.5;
			if (there.z > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))))
				was = between(uv);
			// What a pane or lacquer shows goes along with nobody, and the quicker they are, the more
			// that is off.
			if (moves) hurry = smoothstep(RUNS, 2.0 * RUNS, length((uv - vUv) * uOut));
		}
	}
	float held = min(clamp(was.a, 0.0, 1.0), around * SPREADS + PLUS / MOST) * MOST;
	// Whoever has looked at a place for long believes in it; what has been there for a frame or two
	// may be the trail of somebody. All around is asked, for the pixel itself may just have been missed.
	float known = smoothstep(MOVES, KNOWN, around * MOST);
	vec3 seen = split(was.rgb), old = allowed(seen, mix(BOX, BOX_KNOWN, known), c, n, s, e, w);
	// Outside of what this frame shows around, the past is something that has gone, or a wire this
	// frame looked past. A wire has the same on both its sides, and that is what is seen here now.
	float gone = smoothstep(0.0, mix(NOTICED, NOTICED_KNOWN, known), most(abs(seen - old)));
	float beside = min(max(most(abs(wasN - c)), most(abs(wasS - c))), max(most(abs(wasE - c)), most(abs(wasW - c))));
	float wire = 1.0 - smoothstep(WIRE, 2.0 * WIRE, beside / max(most(abs(seen - c)), 0.02));
	// Whoever walks by leaves specks that look like bits of wire; but all around them is new as well.
	wire *= who > 0 || flows ? 0.0 : smoothstep(0.3, 0.6, around * MOST / max(trust, 1e-3));
	// Nor has anything changed where all around is long known and what is seen now was there already:
	// then it is something finer than a drawn pixel, hit in one frame and missed in the next. A shadow
	// that falls on it makes all of it darker at once.
	vec3 over = max(max(wasN, wasS), max(wasE, wasW)), under = min(min(wasN, wasS), min(wasE, wasW));
	float among = 1.0 - smoothstep(0.0, NOTICED, most(max(c - over, under - c)));
	vec3 shift = abs(c + n + s + e + w - seen - wasN - wasS - wasE - wasW) * 0.2;
	among *= 1.0 - smoothstep(NOTICED_KNOWN, 2.0 * NOTICED_KNOWN, most(shift));
	if (who == 0 && !flows) wire = max(wire, among * known);
	float changed = gone * (1.0 - wire);
	old = mix(seen, old, changed);
	float spread = most(max(max(max(c, n), max(s, e)), w) - min(min(min(c, n), min(s, e)), w));
	trust = mix(trust, min(trust, QUICK * along(most(shift), spread)), hurry);
	held = min(stays(held, gone, wire, known), trust);
	// What nobody has seen before gets the smooth picture; later only what looked close by counts. As
	// long as that is what one sees of whoever moves, and of what they have uncovered, it is worth
	// twelve looks more.
	float knows = uStill ? SURE : SOON;
	if (held < (who > 0 || uStill ? knows : FRESH)) alone = split(enlarged(tFlat, at));
	float sure = smoothstep(0.5, knows, held);
	vec3 fresh = mix(alone, c, sure);
	weight = mix(ALONE, weight, sure);
	vec3 sum = joined((old * held + fresh * weight) / (held + weight));
	// Eight bits are too coarse to add a thirtieth to; rounded by chance they are right on average.
	float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTurnOf * 5.588238, vec2(0.06711056, 0.00583715))));
	// What is gone in the next frame is not worth much to it.
	float keeps = min(held + weight, MOST) / MOST * (who == LOST ? PASSES : 1.0);
	gl_FragColor = vec4(sum, keep(keeps, moves)) + (dice - 0.5) / 255.0;
}`;

/** Onto the screen: a little sharper by how much room there is up to white and down to black, as in
 * the last step of the film (develop.ts), for the picture has been softened a little on its way. Two
 * looks at a corner of the pixel, each the mean of four, say what lies around: with the pixel itself
 * three instead of five, and the diagonal does not show. */
export const SHOW_GLSL = /* glsl */ `
uniform sampler2D tNow;
uniform float uSharp;
void main() {
	vec2 one = 1.0 / vec2(textureSize(tNow, 0));
	vec3 m = texelFetch(tNow, ivec2(gl_FragCoord.xy), 0).rgb;
	vec3 a = (4.0 * textureLod(tNow, (gl_FragCoord.xy + 0.5) * one, 0.0).rgb - m) / 3.0;
	vec3 b = (4.0 * textureLod(tNow, (gl_FragCoord.xy - 0.5) * one, 0.0).rgb - m) / 3.0;
	const vec3 SEEN = vec3(0.299, 0.587, 0.114);
	vec3 bright = vec3(dot(m, SEEN), dot(a, SEEN), dot(b, SEEN));
	float high = max(bright.x, max(bright.y, bright.z)), low = min(bright.x, min(bright.y, bright.z));
	float k = -uSharp * sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-3), 0.0, 1.0));
	gl_FragColor = vec4((m + (a + b) * k) / (1.0 + 2.0 * k), 1.0);
}`;
