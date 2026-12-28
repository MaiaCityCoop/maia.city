// Where a guest is at a second and how they sit, stand, drink and sway: the halls' own version of
// what people/people-glsl.ts knows of the street. Bodies near by, pictures far off and every glass
// use it, so a hand and its glass never part. The skins and clothes stay the city's.
import { BUILD } from '../../../people/build';
import { READ_LIBRARY } from '../../../people/library';
import {
	PEOPLE_ROW,
	PER_PERSON,
	PERSON_VERTEX,
	POSE,
	WAYS_WIDTH
} from '../../../people/people-glsl';
import { B } from '../../../people/motion/bones';
import { SWERVE } from '../../visit/swerve';
import { CLIPS, type Mode, ROUND, SLOT } from './clips';
import { TIPPED } from './limbs';
import { MUG } from './mug';

const f = (v: number) => v.toFixed(5);
const MODES: Record<Mode, number> = { loop: 0, slot: 1, beat: 2, step: 3 };
/** Metres over the floor from which small and tall people are measured, so that small ones reach
 * the table as well, and from which somebody sways. */
const FROM = { sit: [0.8, 0.5], bench: [0.48, 0.48], floor: [0, 0] } as const;
/** How strongly the back of a shoulder stays where it is while the arm goes ahead. */
const REACH = 3.5;
/** Seconds it takes to go over from one movement to the next. */
export const OVER = 0.85;

const WHERE = /* glsl */ `
uniform highp sampler2D uPeople;
uniform highp sampler2D uWays;
/** What everybody is doing: two movements, when each began, how full the glass was at each. */
uniform highp sampler2D uNow;
/** Seconds of the hall's own clock, 0 to ${ROUND}, and how merry the hall is. */
uniform float uClock;
uniform float uMerry;
${SWERVE}/** Row, poses, seconds or metres of a round, and how it runs. */
const vec4 CLIPS[${CLIPS.length}] = vec4[${CLIPS.length}](${CLIPS.map(
	(c) => `vec4(${c.row}.0, ${c.poses}.0, ${f(c.round)}, ${MODES[c.mode]}.0)`
).join(', ')});
const vec2 FROM[${CLIPS.length}] = vec2[${CLIPS.length}](${CLIPS.map(
	(c) => `vec2(${FROM[c.stance].map(f).join(', ')})`
).join(', ')});
struct Person {
	vec3 at;
	float heading;
	/** For the glances of the head. */
	float phase;
	int clip;
	float scale;
	vec4 looks;
	/** Rows of the table of poses, where between two of them, and how far one has gone over. */
	float rowA, rowB, mixed;
	/** Height one is measured from; from where and how far one leans to the right. */
	float from, seat, sway;
	float level;
	/** From the middle of the glass over the table to where it meets the others; the turn there. */
	vec2 meet;
	float turn;
	vec2 spot;
};
vec4 row(int person, int n) {
	return texelFetch(uPeople, ivec2((person % ${PEOPLE_ROW}) * ${PER_PERSON} + n, person / ${PEOPLE_ROW}), 0);
}
vec4 way(int i) { return texelFetch(uWays, ivec2(i % ${WAYS_WIDTH}, i / ${WAYS_WIDTH}), 0); }
float since(float start) { return mod(uClock - start + ${f(ROUND / 2)}, ${f(ROUND)}) - ${f(ROUND / 2)}; }
float shareOf(int k, float start, float seed) {
	vec4 c = CLIPS[k];
	// Players hold still in the pauses of the band.
	if (start < 0.0) return 0.0;
	if (c.w < 0.5) return fract(uClock / c.z + seed);
	if (c.w < 1.5) return clamp(since(start) / ${f(SLOT)}, 0.0, 1.0);
	return fract(uClock / c.z + 0.05 * (seed - 0.5));
}
Person personAt(int id, float time) {
	vec4 a = row(id, 0), b = row(id, 1), c = row(id, 2);
	Person p;
	p.looks = row(id, 5);
	p.scale = c.x;
	p.meet = vec2(0.0);
	p.turn = 0.0;
	p.level = 0.8;
	p.spot = vec2(fract(p.looks.x * 37.0) - 0.5, fract(p.looks.x * 91.0) - 0.5) * vec2(0.09, 0.08);
	p.phase = uClock / 10.0 + p.looks.x * 7.0;
	if (b.x > 0.0) {
		// Closed ways along the aisles; the feet keep step with the metres.
		float gone = a.w + b.x * uClock;
		float s = mod(gone, a.y * a.z) / a.z;
		float whole = min(floor(s), a.y - 1.0);
		vec4 from = way(int(a.x + whole)), to = way(int(a.x + mod(whole + 1.0, a.y)));
		float part = s - whole;
		float turn = mod(to.w - from.w + 9.42477796, 6.28318531) - 3.14159265;
		p.heading = from.w + turn * part;
		p.at = mix(from.xyz, to.xyz, part) + vec3(cos(p.heading), 0.0, sin(p.heading)) * b.y;
		p.at += vec3(cos(p.heading), 0.0, sin(p.heading)) * swerve(p.at, p.heading);
		p.clip = int(b.z);
		vec4 clip = CLIPS[p.clip];
		p.rowA = p.rowB = clip.x + fract(gone / (clip.z * c.x) + p.looks.x) * clip.y;
		p.mixed = p.from = p.seat = p.sway = 0.0;
		return p;
	}
	p.at = a.xyz;
	p.heading = a.w;
	p.meet = b.yz;
	p.turn = b.w;
	vec4 now = texelFetch(uNow, ivec2(id % 256, id / 256), 0);
	int both = int(now.x), full = int(now.w);
	int one = both % 64, two = both / 64;
	float into = since(now.z);
	p.mixed = smoothstep(0.0, ${f(OVER)}, into);
	if (one == two && CLIPS[one].w != 1.0) p.mixed = 0.0;
	float shareA = shareOf(one, now.y, p.looks.x);
	p.rowA = CLIPS[one].x + shareA * CLIPS[one].y;
	p.rowB = CLIPS[two].x + shareOf(two, now.z, p.looks.x) * CLIPS[two].y;
	p.clip = p.mixed > 0.5 ? two : one;
	#ifdef STILL
		// Who sits for a small picture does so in one pose.
		p.rowA = p.rowB = now.y;
		p.mixed = 0.0;
	#endif
	vec2 from = mix(FROM[one], FROM[two], p.mixed);
	p.from = from.x;
	p.seat = from.y;
	// c.w: which way the bench looks, and a little of its own time for every table.
	p.sway = sin((uClock / 3.75 + 0.1 * fract(abs(c.w))) * 6.28318531) * sign(c.w);
	float sips = CLIPS[one].w > 0.5 && CLIPS[one].w < 1.5 ? smoothstep(0.42, 0.7, shareA) : step(0.0, into);
	p.level = mix(float(full % 64), float(full / 64), max(sips, step(0.0, into))) / 63.0;
	return p;
}
`;

/** Reads the table: a bone of the body, or one of the three lines that tell what is no bone. */
const ROWS = /* glsl */ `
uniform highp sampler2D uPoses;
vec4 told(float at, int x) {
	float k = floor(at);
	vec4 a = texelFetch(uPoses, ivec2(x, int(k)), 0);
	return a + (texelFetch(uPoses, ivec2(x, int(k) + 1), 0) - a) * (at - k);
}
vec4 lineOf(Person p, int x) {
	vec4 a = told(p.rowA, x);
	return p.mixed > 0.002 ? a + (told(p.rowB, x) - a) * p.mixed : a;
}
/** On the table, where the glasses meet, mouth, lids. */
vec4 saysOf(Person p) { return lineOf(p, 48); }
/** Turns what is over the hips towards the place where the glasses meet. */
vec3 turned(vec3 v, float turn) {
	float c = cos(turn), s = sin(turn);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
mat4 boneOf(Person p, int bone) {
	mat4 m = transpose(mat4(lineOf(p, bone * 3), lineOf(p, bone * 3 + 1), lineOf(p, bone * 3 + 2),
		vec4(0.0, 0.0, 0.0, 1.0)));
	if (bone < 1 || bone > 8 || abs(p.turn) < 0.01) return m;
	float turn = p.turn * saysOf(p).y;
	for (int i = 0; i < 4; i++) m[i].xyz = turned(m[i].xyz, turn);
	return m;
}
/** From a body of ordinary height to this one, on its seat, leaning with the music. */
vec3 grown(Person p, vec3 v, float sways) {
	v *= p.scale;
	v.y += (1.0 - p.scale) * p.from;
	v.x += p.sway * sways * 0.105 * max(v.y - p.seat, 0.0);
	return v;
}
/** The glass: where the palm that holds it is, how far that is from where the bones have it, and
 * how much more it is tipped the emptier it is. */
struct Glass { vec3 palm; vec3 give; float tip; float grip; };
Glass glassOf(Person p) {
	vec4 says = saysOf(p), lips = lineOf(p, 49), palm = lineOf(p, 50);
	vec3 bones = grown(p, turned(palm.xyz, p.turn * says.y), lips.w);
	// On the table and where glasses meet metres count, whoever holds them.
	vec3 aim = palm.xyz + vec3(p.spot.x, 0.0, p.spot.y) * says.x + vec3(p.meet.x, 0.0, p.meet.y) * says.y;
	Glass g;
	g.palm = mix(bones, aim, max(says.x, says.y));
	float high = ${f(MUG.foot)} + p.level * ${f(MUG.line - MUG.foot)};
	float needs = min(atan((${f(MUG.high)} - high) / ${f(MUG.r - MUG.wall)}), 1.36) + 0.06;
	g.tip = (needs - ${f(TIPPED)}) * lips.z;
	vec3 off = (palm.xyz - vec3(0.0, lips.xy)) * p.scale;
	float c = cos(g.tip), s = sin(g.tip);
	g.palm += vec3(off.x, c * off.y - s * off.z, s * off.y + c * off.z) - off;
	g.give = g.palm - bones;
	g.grip = palm.w;
	return g;
}
`;
/** What the poses of the street end with, for a body that shares a table with others. */
const SETTLE = /* glsl */ `
	place = grown(p, place, first < 9 ? lineOf(p, 49).w : p.seat > 0.49 ? 0.0 : lineOf(p, 49).w);
	if (first > 5 && first < 9) {
		// The arm gives a finger's breadth where the glass has to be at a certain place.
		Glass g = glassOf(p);
		place += g.give * g.grip * smoothstep(1.42, 0.92, a.y);
	}`;

/** Of an arm that reaches over a table only the front of the shoulder comes along: at the back the
 * cloth stays on the shoulder blade, or it would hang down there like a cape. Sleeve and trunk ask
 * the same, so no seam opens between them. */
const REACHING = /* glsl */ `
	bool ofTrunk = first == ${B.chest};
	int reaches = ofTrunk ? second : first;
	if ((ofTrunk || second == ${B.chest}) && (reaches == ${B.upperL} || reaches == ${B.upperR})) {
		float along_ = ofTrunk ? b.z : 1.0 - b.z;
		float raised = clamp(1.0 - dot(boneOf(p, ${B.chest})[1].xyz, boneOf(p, reaches)[1].xyz), 0.0, 1.0);
		along_ = pow(max(along_, 0.0), 1.0 + ${REACH.toFixed(1)} * raised * smoothstep(-0.02, 0.04, rest.z));
		b.z = ofTrunk ? along_ : 1.0 - along_;
	}`;

const LAID = 'void sitOn(Person p, float share, inout vec3 rest, inout vec3 way, inout mat4 m) {';
/** A skirt in a lap is no board: its flutes go flat, it lies round over both thighs and sags between
 * them, more towards the knees, and only where it falls from them do its folds come back. */
const LAP = /* glsl */ `
	float lies = sits * smoothstep(0.785, 0.7, rest.y) * (1.0 - 0.6 * smoothstep(0.47, 0.36, rest.y));
	float down = 0.8 - rest.y, wide = 0.206 + 0.146 * down;
	float side = clamp(rest.x / wide, -1.0, 1.0), ahead = rest.z < 0.0 ? 1.0 : -1.0;
	float arch = pow(max(1.0 - pow(abs(side), 3.0), 0.0), 0.5);
	float sag = (0.012 + 0.03 * smoothstep(0.68, 0.48, rest.y)) * exp(-rest.x * rest.x / 0.0036);
	float folds = 0.004 * sin(rest.x * 46.0 + 5.0 * sin(rest.y * 9.0 + p.looks.x * 40.0));
	float high = rest.z < 0.0 ? 0.098 * arch - sag + folds : 0.09 * arch;
	float knee = smoothstep(0.58, 0.49, rest.y) * smoothstep(0.38, 0.47, rest.y);
	rest.z = mix(rest.z, -ahead * high - 0.018 * knee * step(rest.z, 0.0), lies);
	rest.x = mix(rest.x, side * 0.195, lies);
	vec3 over = normalize(vec3(side * abs(side) * 1.3 - sag * rest.x * 160.0 * ahead - 6.0 * folds, 0.0, -ahead * (arch + 0.15)));
	way = normalize(mix(way, over, lies));`;

function swap(text: string, from: string, to: string): string {
	if (!text.includes(from)) throw new Error(`the city's people have changed: ${from.slice(0, 60)}`);
	return text.replace(from, () => to);
}
/** Where the city's people begin to sit. */
const SITS = 'void sitOn(';
function ownPose(): string {
	const [from, to] = [POSE.indexOf('uniform highp sampler2D uPoses;'), POSE.indexOf(SITS)];
	if (from < 0 || to < 0) throw new Error('the city poses its people in another way now');
	let own = ROWS + POSE.slice(to);
	own = swap(own, 'place *= p.scale;', SETTLE);
	own = swap(own, 'gaze(p.looks.x, p.phase, p.holds, p.umbrella)', 'glance(p)');
	// Nobody has an umbrella up in a hall.
	own = swap(own, ' && p.umbrella) {', ' && false) {');
	own = swap(own, 'lean(build, p.holds, place, normal)', 'lean(build, 0, place, normal)');
	own = swap(own, 'rest.z *= 1.0 - 0.38 * sits * smoothstep(0.785, 0.66, rest.y);', LAP);
	own = swap(own, 'void sitOn(Person p, float share, inout vec3 rest, inout mat4 m) {', LAID);
	own = swap(own, 'sitOn(p, b.z, rest, m);', 'sitOn(p, b.z, rest, way, m);');
	own = swap(
		own,
		'mat4 m = boneOf(p, first);\n	bodyBend = 0.0;',
		`${REACHING}\n	mat4 m = boneOf(p, first);\n	bodyBend = 0.0;`
	);
	return own;
}
const GLANCE = /* glsl */ `
/** Eyes and head go to and fro between the others, but not while one drinks. */
vec2 glance(Person p) {
	float busy = max(lineOf(p, 49).z, max(saysOf(p).y, saysOf(p).w * 0.7));
	return gaze(p.looks.x, p.phase, 0, false) * (1.0 - busy) * 0.75;
}
/** Slow lids of the merry, and mouths that sing, laugh and drink. */
float lidsOf(Person p) { return max(saysOf(p).w, blinkOf(p.looks.x, uClock)); }
float mouthOf(Person p) { return saysOf(p).z; }
`;
export const HALL_PERSON = `${READ_LIBRARY}${BUILD}${WHERE}${ownPose().replace(
	SITS,
	() => `${GLANCE}${SITS}`
)}`;

/** Puts the hall's way of being somewhere into a shader written for the street's. */
export function inside(vertexShader: string): string {
	return swap(vertexShader, PERSON_VERTEX, HALL_PERSON);
}
