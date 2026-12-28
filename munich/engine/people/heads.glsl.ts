// Nobody has anybody else's face. The heads of the library are a few means; here every seed pulls
// one of them about: long or short, broad or narrow, a nose, a chin, ears of its own, one half
// never quite the other. Hair, hats and glasses go through the same sum, so they still sit on it.
// The same place shuts the lids for a blink and drops the jaw of whoever speaks.
import { BALL, EYE, MOUTH } from './models/grow/face';
import { TWIST } from './models/grow/holds';
import { BEARD_CODE } from './measured/beard-field';
import { JAW_SHARE } from './measured/mouth';
import { FACE_MARK, MARKS } from './models/paint';

const n = (v: number) => v.toFixed(5);
const { from, nape, jaw, middle, out, ahead } = TWIST;
const has = (mark: number) => `(code / ${mark}) % 2 == 1`;

export const OWN_HEAD = /* glsl */ `
float bellOf(float v, float wide) { v /= wide; return exp(-v * v); }
/** A number of one's own from -1 to 1, mostly near 0. */
float ownOf(float seed, float salt) {
	float a = fract(sin(seed * 91.7 + salt * 12.9898) * 43758.5453);
	float b = fract(sin(seed * 47.3 + salt * 78.233) * 24634.6345);
	return a + b - 1.0;
}
struct Own { vec4 wide, nose, form, off; };
Own ownHead(float seed) {
	return Own(vec4(ownOf(seed, 1.0), ownOf(seed, 2.0), ownOf(seed, 3.0), ownOf(seed, 4.0)),
		vec4(ownOf(seed, 5.0), ownOf(seed, 6.0), ownOf(seed, 7.0), ownOf(seed, 8.0)),
		vec4(ownOf(seed, 9.0), ownOf(seed, 10.0), ownOf(seed, 11.0), ownOf(seed, 12.0)),
		vec4(ownOf(seed, 13.0), ownOf(seed, 14.0), ownOf(seed, 15.0), ownOf(seed, 16.0)));
}
/** Where a point of the mean head lies on this one. */
vec3 pulled(Own o, vec3 r) {
	float ahead = smoothstep(0.03, -0.05, r.z);
	vec3 p = r;
	// Jaw, cheek bones, temples: each as broad as it likes.
	float jaw = bellOf(r.y - 1.572, 0.03), cheek = bellOf(r.y - 1.633, 0.026), brow = smoothstep(1.65, 1.71, r.y);
	p.x *= 1.0 + 0.085 * o.wide.x * jaw + 0.05 * o.wide.y * cheek + 0.035 * o.wide.z * brow;
	// The lower face long or short, the nose too, the skull high or low, the back of it round or flat.
	float chin = smoothstep(${n(MOUTH + 0.002)}, 1.558, r.y) * smoothstep(1.5, 1.545, r.y);
	p.y -= 0.0055 * o.wide.w * chin * ahead;
	p.y += 0.007 * o.form.w * smoothstep(1.69, 1.76, r.y);
	p.z += 0.007 * o.form.x * smoothstep(0.03, 0.1, r.z) * smoothstep(1.52, 1.62, r.y);
	float side = abs(r.x);
	float bridge = bellOf(r.x, 0.0115) * ahead * step(r.z, -0.05);
	float tip = bellOf(r.y - 1.6235, 0.009) * bellOf(r.x, 0.017) * step(r.z, -0.075);
	p.z -= bridge * (0.0032 * o.nose.x * bellOf(r.y - 1.647, 0.012) + 0.0045 * o.nose.y * bellOf(r.y - 1.6245, 0.012));
	p.y += tip * 0.0032 * o.nose.z;
	p.x += r.x * tip * 0.24 * o.nose.w;
	// Chin, brow and lips come forward or stay back.
	p.z -= ahead * bellOf(r.x, 0.028) * (0.0042 * o.form.y * bellOf(r.y - 1.559, 0.014)
		+ 0.002 * o.off.w * bellOf(r.y - ${n(MOUTH)}, 0.01));
	p.z -= ahead * 0.0028 * o.form.z * bellOf(r.y - 1.6755, 0.01) * smoothstep(0.06, 0.035, side);
	// Eyes nearer to each other or further apart.
	p.x += sign(r.x) * 0.0016 * o.off.x * bellOf(side - ${n(EYE[0])}, 0.02) * bellOf(r.y - ${n(EYE[1])}, 0.02) * ahead;
	// Nobody is the same left and right.
	p.x += ahead * o.off.y * 0.0018 * smoothstep(1.665, 1.6, r.y) * smoothstep(1.5, 1.55, r.y);
	p.y += ahead * o.off.z * 0.0009 * clamp(r.x / 0.03, -1.0, 1.0) * bellOf(r.y - 1.64, 0.045);
	return p;
}
/** How far somebody's head is sunk between the shoulders and carried ahead of them, 0 to 1. */
float sunkOf(float seed) { return 0.35 + 0.65 * fract(seed * 5.31); }
/** 1 where a jaw lies over the neck, 0 at the throat and behind (TWIST in models/grow/holds.ts). */
float jawAt(vec3 r) {
	return smoothstep(${n(out[0])}, ${n(out[1])}, length(vec2(r.x, r.z - ${n(middle)}))) * smoothstep(${n(ahead[0])}, ${n(ahead[1])}, r.z);
}
/** 1 at a throat. The head of a child is larger than its neck: a throat that grew with it would come
 * out through the collar. */
float throatAt(vec3 r) {
	return (1.0 - jawAt(r)) * smoothstep(${n(ahead[0])}, ${n(ahead[1])}, r.z) * smoothstep(1.56, 1.52, r.y);
}
/**
 * How a head sits on this body: whoever is heavy has a fuller jaw, neck and chin, and hardly
 * anybody stands like a bust: heads are carried ahead of the shoulders and sunk between them.
 */
void carriedHead(float girth, float seed, inout vec3 r) {
	float heavy = clamp((girth - 1.0) * 5.0, -0.8, 1.0);
	// Only above the collar, or skin would come through it.
	float low = smoothstep(1.655, 1.575, r.y) * smoothstep(1.485, 1.55, r.y);
	r.x *= 1.0 + (heavy > 0.0 ? 0.1 : 0.06) * heavy * low;
	r.z += 0.006 * heavy * low * smoothstep(0.0, 0.06, r.z);
	// Under the chin the throat fills up, forward and not down: a second chin that hung lower than
	// the first would show from the front, as teeth along its edge, for corners are few down there.
	r.z -= 0.007 * max(heavy, 0.0) * throatAt(r) * smoothstep(1.485, 1.515, r.y);
	// Skull and jaw are one piece: the neck gives way under the chin, no higher.
	float sunk = sunkOf(seed) * smoothstep(${n(from)}, mix(${n(nape + 0.025)}, ${n(jaw)}, jawAt(r)), r.y);
	r.y -= 0.015 * sunk;
	r.z -= 0.02 * sunk;
}
/** 0 open, 1 shut: a fifth of a second every few, at everybody's own beat. */
float blinkOf(float seed, float time) {
	float t = time / (2.6 + 2.8 * fract(seed * 17.3)) + seed * 91.0;
	float beat = fract(t + 0.25 * sin(floor(t) * 7.7));
	return smoothstep(0.0, 0.018, beat) * smoothstep(0.055, 0.025, beat);
}
/** How far the mouth stands open: syllables, words, and the other one's turn. */
float speechOf(float seed, float time) {
	float turn = smoothstep(0.1, 0.35, sin(time * 0.55 + seed * 40.0) + 0.35 * sin(time * 1.31 + seed * 9.0));
	float word = 0.55 + 0.45 * sin(time * 3.7 + seed * 23.0);
	return turn * word * (0.5 + 0.5 * sin(time * 17.0 + 2.0 * sin(time * 5.0 + seed * 70.0)));
}
void shutLid(float shut, inout vec3 r) {
	float side = sign(r.x);
	vec3 c = vec3(${n(EYE[0])} * side, ${n(EYE[1])}, ${n(EYE[2])});
	vec3 d = r - c;
	float far = length(d), t = (abs(r.x) - 0.0168) / 0.0294;
	// The row the lid belongs to goes on round the head: that stays.
	shut *= smoothstep(-0.06, 0.06, t) * smoothstep(1.06, 0.94, t);
	if (shut <= 0.0 || far > 0.03) return;
	t = clamp(t, 0.0, 1.0);
	float low = -0.0017 + 0.0024 * t - 0.0044 * pow(sin(3.14159 * pow(t, 1.22)), 0.82);
	d.y = mix(d.y, low + max(far - ${n(BALL + 0.0016)}, 0.0) * 0.5, shut);
	d.z = -sqrt(max(far * far - d.y * d.y - d.x * d.x, 1e-6));
	r = c + d;
}
void openJaw(float open, inout vec3 r) {
	float near = smoothstep(${n(MOUTH - 0.018)}, ${n(MOUTH - 0.002)}, r.y);
	float w = mix(1.0, smoothstep(0.027, 0.006, abs(r.x)), near) * smoothstep(0.0, -0.045, r.z)
		* smoothstep(1.53, 1.55, r.y);
	r.y -= open * w * 0.0105;
	r.z += open * w * 0.0035;
}
/** The upper lid of a measured head turns about the ball; every corner of it knows how far. */
void turnLid(float by, inout vec3 r) {
	vec3 c = vec3(sign(r.x) * ${n(EYE[0])}, ${n(EYE[1])}, ${n(EYE[2])});
	float co = cos(by), si = sin(by);
	r.yz = c.yz + mat2(co, -si, si, co) * (r.yz - c.yz);
}
/** Down and a little back: where a jaw that hangs from before the ears takes the chin. */
const vec2 SPEAKS = vec2(-0.0098, 0.0034);
/** How far skin goes with the jaw, by the second number it was told. Down to the ears that number may
 * also be the edge of the hair, on the nape and before the ear: that stays. */
float spoken(float told, float y, float z) {
	if (y > 1.632 || told > ${n(JAW_SHARE + 0.01)}) return 0.0;
	return told / ${n(JAW_SHARE)} * smoothstep(-0.005, -0.02, z) * max(smoothstep(1.606, 1.596, y), smoothstep(-0.03, -0.045, z));
}
/** How far a place of the lower face goes along with the jaw, read off the measured heads. */
float onJaw(vec3 r) {
	float front = smoothstep(-0.06, -0.1, r.z);
	float down = 1.0 - smoothstep(mix(1.54, 1.566, front), mix(1.615, 1.586, front), r.y);
	return down * (1.0 - smoothstep(-0.085, 0.0, r.z)) * smoothstep(1.5, 1.54, r.y - 0.7 * (r.z + 0.08));
}
/**
 * What moves in a measured face. Its corners say themselves how far they go along: a lid by the
 * first number they were told, the jaw by the second. The corners of the mouth lift a little, with
 * some people more than with others, and fall when it opens wide.
 */
void movedFace(float seed, int code, float shut, float open, inout vec3 r) {
	if (${has(FACE_MARK.lid)}) turnLid(cornerTold.x * shut, r);
	if (r.y > 1.632 || cornerTold.y > ${n(JAW_SHARE + 0.01)}) return;
	float jaw = open * spoken(cornerTold.y, r.y, r.z);
	float side = abs(r.x);
	float corner = bellOf(side - 0.027, 0.012) * bellOf(r.y - 1.582, 0.012) * smoothstep(-0.05, -0.066, r.z);
	float glad = (0.35 + 0.65 * ownOf(seed, 17.0)) * (1.0 - 0.5 * open);
	r += corner * glad * vec3(sign(r.x) * 0.0012, 0.0019, 0.0008);
	r.yz += jaw * SPEAKS;
}
/** The whole of it for one corner of head, hair or hat, before the head turns. */
void ownFace(float seed, float mark, float shut, float open, inout vec3 r, inout vec3 way) {
	int code = int(fract(mark) * ${MARKS}.0 + 0.5);
	Own o = ownHead(seed);
	bool measured = ${has(FACE_MARK.measured)};
	// The ball sinks a little while the lid comes down over it.
	if (mark >= 13.0 && !measured) r.z += 0.0055 * smoothstep(0.0, 0.35, shut);
	if (mark < 1.0 && measured) movedFace(seed, code, shut, open, r);
	else if (mark < 1.0) {
		if (shut > 0.0 && r.y > 1.6 && r.z < -0.03 && ${has(FACE_MARK.lid)}) shutLid(shut, r);
		if (open > 0.0 && ${has(FACE_MARK.jaw)}) openJaw(open, r);
	}
	// Nobody's hair is as thick as the next one's.
	else if (mark < 2.0 && code < ${BEARD_CODE}) r += way * 0.003 * o.nose.x * smoothstep(1.55, 1.68, r.y);
	// A beard goes along with the jaw it grows on.
	else if (mark < 2.0) r.yz += open * onJaw(r) * SPEAKS;
	vec3 at = pulled(o, r);
	// The way out turns as the skin around it is pulled.
	vec3 a = normalize(abs(way.y) < 0.9 ? cross(vec3(0.0, 1.0, 0.0), way) : cross(vec3(1.0, 0.0, 0.0), way));
	vec3 b = cross(way, a);
	const float e = 0.002;
	vec3 turned = cross(pulled(o, r + a * e) - at, pulled(o, r + b * e) - at);
	way = normalize(turned);
	r = at;
}
`;
