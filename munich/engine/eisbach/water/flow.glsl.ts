// How the water's pattern travels. Everything is laid out in metres down the stream (u) and across
// it (v), and carried along by two copies that take turns: while one is at its strongest the other
// jumps back unseen, so nothing is ever drawn out into a smear. Shared by the points of the sheet
// and by its colour, so a lump casts the shade that belongs to it.
import { WAVE } from '../plan';
import { STEEPEST } from './grain';

const f = (v: number) => v.toFixed(5);

/** Metres a picture of matter spans, along the stream and across it. */
export const SPAN = { lump: [2.2, 1.7], lace: [2.1, 1.2], fine: [0.71, 0.5] } as const;
const over = ([a, b]: readonly [number, number]) => `/ vec2(${f(a)}, ${f(b)})`;

/** Needs uTime, tMatter, tLean and SURFACE_GLSL of the plan. */
export const FLOW_GLSL = /* glsl */ `
uniform sampler2D tMatter, tLean;
uniform vec3 uCrest;
/** How the wave stands this season: x how far the break reaches up the ramp at the east wall,
 * y how strong broken water crosses the tongue, z how much lace lies on the glassy face. */
uniform vec3 uStand;

vec2 toStream(vec2 at) {
	vec2 p = at - vec2(${f(WAVE.at[0])}, ${f(WAVE.at[1])});
	return vec2(p.x * ${f(WAVE.down[0])} + p.y * ${f(WAVE.down[1])}, p.y * ${f(WAVE.down[0])} - p.x * ${f(WAVE.down[1])});
}
/** A slope along and across the stream as a slope east and south. */
vec2 toCity(vec2 lean) {
	return vec2(lean.x * ${f(WAVE.down[0])} - lean.y * ${f(WAVE.down[1])}, lean.x * ${f(WAVE.down[1])} + lean.y * ${f(WAVE.down[0])});
}
/** Metres behind the crest. */
float behindCrest(vec2 p) {
	return p.x - (uCrest.x + p.y * (uCrest.y + p.y * uCrest.z)) / (1.0 + max(p.x - 4.0, 0.0) / 6.0);
}
/** The two copies' places, and how much of the first one shows. */
struct Turn { vec2 a, b; float share; };
Turn turnOf(vec2 p, float speed, float beat, float own) {
	float t = uTime / beat + own;
	float i = floor(t), j = floor(t + 0.5);
	float x = t - i, y = t + 0.5 - j;
	Turn turn;
	turn.a = p - vec2(speed * beat * (x - 0.5), 0.0) + vec2(fract(i * 0.754877), fract(i * 0.569840)) * 23.0;
	turn.b = p - vec2(speed * beat * (y - 0.5), 0.0) + vec2(fract(j * 0.569840 + 0.3), fract(j * 0.754877 + 0.6)) * 23.0;
	turn.share = 1.0 - abs(2.0 * x - 1.0);
	return turn;
}
/** Mixes two evenly spread values so that the mixture is as strong as each of them. */
float even2(float a, float b, float share) {
	float keep = sqrt(share * share + (1.0 - share) * (1.0 - share));
	return (mix(b, a, share) - 0.5) / keep + 0.5;
}
vec2 lean2(vec2 a, vec2 b, float share) {
	float keep = sqrt(share * share + (1.0 - share) * (1.0 - share));
	return (mix(b, a, share) - 0.5) / keep * ${f(2 * STEEPEST)};
}
/** Distant places take their turns at different times, or the whole stream would pulse. It has to
 * change slowly from place to place: where it does not, it wrings the pattern into marble. */
float ownTime(vec2 p) {
	return 0.24 * sin(0.3 * p.x + 1.1 * sin(0.4 * p.y)) + 0.16 * sin(0.5 * p.y - 0.17 * p.x);
}
/** Where white water boils on the spot its lumps last half a second; carried along they last longer. */
float beatAt(float s) { return mix(0.62, 1.5, smoothstep(3.0, 9.0, s)); }
/** White water moves slower than the clear stream under it, and at the break it hardly gets away. */
float paceAt(float s, float speed) { return speed * mix(0.3, 0.85, smoothstep(1.0, 7.0, s)); }
/** How high white water is thrown up in lumps, metres from valley to top. */
float heapAt(float s, float foam) {
	return foam * foam * mix(0.27, 0.1, smoothstep(4.0, 13.0, s)) * smoothstep(-4.2, -0.6, s)
		// Broken water on the tongue stands up in ridges too.
		+ foam * 0.2 * (1.0 - smoothstep(-3.6, -2.4, s));
}
Turn lumpTurn(vec2 p, float s, float speed, float own) {
	return turnOf(p, paceAt(s, speed), beatAt(s), own);
}
vec2 lumpAt(vec2 q) { return q ${over(SPAN.lump)}; }
/** 1 where the wave is broken along the east wall, 0 on the open face. */
float brokenEast(float v) {
	return smoothstep(2.3, 3.9, v + 0.35 * sin(0.37 * uTime) + 0.2 * sin(0.83 * uTime + 1.0));
}
/** The mass of white water that tumbles down the ramp there. lead moves its lower edge ahead:
 * the white has to reach further than the step it stands on, or that step would show green. */
float rollerAt(vec2 p, float s, float lead, float soft) {
	float edge = mix(-0.9, -3.5 * uStand.x, smoothstep(2.4, 5.2, p.y) * step(0.01, uStand.x));
	edge += 0.16 * sin(1.9 * uTime + 2.3 * p.y) + 0.1 * sin(3.1 * uTime + 5.1 * p.y);
	edge += 0.06 * sin(4.3 * uTime + 7.3 * p.y) + 0.05 * sin(11.3 * p.y - 5.7 * uTime);
	return uStand.x * brokenEast(p.y) * smoothstep(edge - lead, edge - lead + soft, s) * (1.0 - smoothstep(2.0, 5.0, s));
}
/** The plan's foam as this season shows it. */
float foamHere(vec2 p, float s, float foam) {
	float before = 1.0 - smoothstep(-3.0, -1.6, s);
	foam *= mix(1.0, uStand.y, before);
	// Below the heap high water runs deep and smooths itself sooner.
	foam *= 1.0 - 0.42 * min(uStand.x, 1.0) * smoothstep(3.0, 8.0, s);
	// At low water the face stays open up to the wall.
	foam *= mix(1.0, smoothstep(0.7, 2.1, s), (1.0 - uStand.x) * brokenEast(p.y));
	float face = smoothstep(-3.4, -1.8, s) * (1.0 - smoothstep(1.0, 2.0, s));
	return clamp(max(max(foam, 0.97 * rollerAt(p, s, 0.42, 0.2)), uStand.z * face), 0.0, 1.0);
}
/** Metres that lumps add to the plan's surface. */
float liftAt(vec2 p, float s, float foam, float speed) {
	Turn t = lumpTurn(p, s, speed, ownTime(p));
	float lump = even2(textureLod(tMatter, lumpAt(t.a), 4.0).r, textureLod(tMatter, lumpAt(t.b), 4.0).r, t.share);
	float broad = even2(textureLod(tMatter, lumpAt(t.a) * 0.37, 4.0).r, textureLod(tMatter, lumpAt(t.b) * 0.37, 4.0).r, t.share);
	// The clear stream behind the wave is choppy too.
	float chop = 0.1 * smoothstep(2.0, 5.0, s) * (1.0 - 0.75 * smoothstep(14.0, 34.0, s));
	float mass = 0.34 * rollerAt(p, s, 0.2, 0.7) * (1.0 - smoothstep(-2.4, 0.4, s));
	return mass + heapAt(s, foam) * (0.8 * lump + 0.5 * broad - 0.52) + chop * (broad - 0.5);
}
`;
