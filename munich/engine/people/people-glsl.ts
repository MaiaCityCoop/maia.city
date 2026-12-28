// The one piece of shader code that knows where a person is and how they stand at a second. The
// near bodies, the far pictures and the shadows under everyone's feet all use it, so a person who
// comes closer does not jump. `whereIs` in table.ts is the same sum in TypeScript.
import { B, JOINT } from './motion/bones';
import { BUILD } from './build';
import { SCENES } from './crowd';
import { READ_LIBRARY } from './library';
import { PALM } from './motion/stances';
import { type Clip, clip, CLIPS, hold, HOLDS, WIDTH } from './motion/clips';

export const PER_PERSON = 6;
export const PEOPLE_ROW = 256;
export const WAYS_WIDTH = 1024;

const list = (name: string, clips: readonly Clip[]) => `
const vec3 ${name}[${clips.length}] = vec3[${clips.length}](${clips
	.map((c) => `vec3(${c.row}.0, ${c.poses}.0, ${c.round.toFixed(4)})`)
	.join(', ')});`;

/** Reads a person's row and says where they are. Needs uTime; `uRain` opens the umbrellas. */
export const WHERE = /* glsl */ `
uniform highp sampler2D uPeople;
uniform highp sampler2D uWays;
uniform float uRain;
uniform float uCrowd[${SCENES.length}];
${list('CLIPS', CLIPS)}
${list('HOLDS', HOLDS)}
struct Person {
	vec3 at;
	float heading;
	/** Rounds of the movement done so far. */
	float phase;
	int clip;
	int holds;
	float scale;
	/** How far somebody who lets a tram pass has come to a stand: 0 walks, 1 stands. */
	float still;
	bool here;
	bool umbrella;
	vec4 looks;
};
vec4 row(int person, int n) {
	return texelFetch(uPeople, ivec2((person % ${PEOPLE_ROW}) * ${PER_PERSON} + n, person / ${PEOPLE_ROW}), 0);
}
vec4 way(int i) { return texelFetch(uWays, ivec2(i % ${WAYS_WIDTH}, i / ${WAYS_WIDTH}), 0); }
Person personAt(int id, float time) {
	vec4 a = row(id, 0), b = row(id, 1), c = row(id, 2);
	Person p;
	p.looks = row(id, 5);
	p.clip = int(b.z);
	p.still = fract(b.z);
	p.holds = int(b.w);
	p.scale = c.x;
	p.here = c.y < uCrowd[int(c.z)];
	p.umbrella = uRain > c.w;
	vec3 clip = CLIPS[p.clip];
	if (b.x <= 0.0) {
		p.at = a.xyz;
		p.heading = a.w;
		p.phase = time / clip.z + p.looks.x;
		return p;
	}
	float gone = a.w + b.x * time;
	float s = mod(gone, a.y * a.z) / a.z;
	float whole = min(floor(s), a.y - 1.0);
	vec4 from = way(int(a.x + whole));
	vec4 to = way(int(a.x + mod(whole + 1.0, a.y)));
	float f = s - whole;
	float turn = mod(to.w - from.w + 9.42477796, 6.28318531) - 3.14159265;
	p.heading = from.w + turn * f;
	p.at = mix(from.xyz, to.xyz, f) + vec3(cos(p.heading), 0.0, sin(p.heading)) * b.y;
	p.phase = gone / (clip.z * c.x) + p.looks.x;
	return p;
}
`;

/** Turns a corner of a model into its place on the moving body, in the person's own frame. */
export const POSE = /* glsl */ `
uniform highp sampler2D uPoses;
mat4 rowBone(int r, int bone) {
	int x = bone * 3;
	return transpose(mat4(texelFetch(uPoses, ivec2(x, r), 0), texelFetch(uPoses, ivec2(x + 1, r), 0),
		texelFetch(uPoses, ivec2(x + 2, r), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 moving(vec3 clip, float phase, int bone) {
	float at = fract(phase) * clip.y;
	float k = floor(at);
	mat4 a = rowBone(int(clip.x + k), bone);
	mat4 b = rowBone(int(clip.x + mod(k + 1.0, clip.y)), bone);
	return a + (b - a) * (at - k);
}
/** The movement of a bone, eased into standing for whoever waits on their way. */
mat4 goes(Person p, int bone) {
	mat4 m = moving(CLIPS[p.clip], p.phase, bone);
	if (p.still <= 0.0) return m;
	vec3 rest = CLIPS[p.clip == ${clip('dogWalk')} ? ${clip('dogStand')} : ${clip('stand')}];
	return m + (moving(rest, uTime / rest.z + p.looks.x, bone) - m) * p.still;
}
mat4 boneOf(Person p, int bone) {
	vec3 clip = CLIPS[p.clip];
	// Codes of the arms: 0 is none, else the number of the hold plus one; left above, right below.
	int own = 0;
	if (bone >= 3 && bone <= 5) own = p.holds / 16;
	else if (bone >= 6 && bone <= 8) own = p.umbrella ? 1 : p.holds % 16;
	else if (bone == 16) own = 1;
	if (own == 0) {
		mat4 m = goes(p, bone);
		if (p.clip > 2 || bone < 3 || bone > 8) return m;
		// Everybody swings their arms by their own measure, and seldom both alike: from hardly at
		// all to a little wider than the walk itself has it.
		float calm = 1.05 * fract(p.looks.x * 57.0) - 0.25 + (bone < 6 ? 0.18 : -0.18) * (fract(p.looks.x * 23.0) - 0.5);
		return m + (goes(p, 1) * moving(HOLDS[${hold('calm')}], p.phase, bone) - m) * calm;
	}
	vec3 arms = HOLDS[own - 1];
	// Calm arms keep step with the legs; what else hands do has a time of its own.
	float beat = own == ${hold('calm') + 1} ? p.phase : p.phase * clip.z / arms.z;
	return goes(p, 1) * moving(arms, beat, bone);
}
/** How far the lids are down, and how far the mouth is open: of whoever talks, and some walk so. */
float lidsOf(Person p) { return blinkOf(p.looks.x, uTime); }
float mouthOf(Person p) {
	bool speaks = p.clip == ${clip('talk')} || p.clip == ${clip('dine')};
	speaks = speaks || (p.clip < 3 && fract(p.looks.x * 57.3) < 0.14);
	return speaks ? speechOf(p.looks.x, uTime) : 0.0;
}
/**
 * A skirt hangs from the thighs. Of whoever sits it lies on them and falls from the knees, no
 * stiff tube, and a calf that swings back takes the cloth behind it along.
 */
void sitOn(Person p, float share, inout vec3 rest, inout mat4 m) {
	float sits = smoothstep(0.75, 0.25, m[1].y);
	rest.z *= 1.0 - 0.38 * sits * smoothstep(0.785, 0.66, rest.y);
	float falls = max(sits * smoothstep(0.55, 0.42, rest.y),
		0.85 * smoothstep(0.52, 0.34, rest.y) * smoothstep(-0.02, 0.07, rest.z));
	if (falls <= 0.0) return;
	mat4 shins = boneOf(p, ${B.shinL}) * (1.0 - share) + boneOf(p, ${B.shinR}) * share;
	m += (shins - m) * falls;
}
vec3 facing(vec3 v, float heading) {
	float c = cos(heading), s = sin(heading);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
const vec3 PALM = vec3(${PALM.join(', ')});
/** Of what lies round the neck: where in the frame of the head over it, and which way that looks. */
vec3 underHead = vec3(0.0), headLooks = vec3(0.0);
/** 1 for the corners that ask: of the skin of a trunk, and of tops with the ends of their sleeves at
 * the shoulders. Every corner of a triangle near a neck has to, or what lies between goes astray. */
float knowsHead(float paint, int bone, float y) {
	return y > 1.2 && (paint < 1.0 ? bone < 3 : (paint >= 2.0 && paint < 3.0) || (paint >= 12.0 && paint < 13.0)) ? 1.0 : 0.0;
}
/** A neck twists: the chin over it is no longer where it was modelled (look/chin.glsl.ts). */
void headOver(Person p, vec2 to, vec3 place) {
	mat4 bone = boneOf(p, ${B.head});
	mat3 head = mat3(bone) * mat3(turnHead(vec3(1.0, 0.0, 0.0), to), turnHead(vec3(0.0, 1.0, 0.0), to), turnHead(vec3(0.0, 0.0, 1.0), to));
	underHead = (place - (bone * vec4(NECK, 1.0)).xyz) * head / p.looks.z + NECK + vec3(0.0, 0.015, 0.02) * sunkOf(p.looks.x);
	headLooks = head * vec3(0.0, 0.0, -1.0);
}
/** How far the joint a corner lies at is bent, for the folds of sleeves and knees. */
float bodyBend = 0.0;
void bodyAt(Person p, vec4 a, vec4 b, out vec3 place, out vec3 normal) {
	int bones = int(b.y);
	int first = bones % 32, second = bones / 32;
	vec3 rest = a.xyz, way = unpackNormal(a.w);
	Build build = buildOf(p.looks.y);
	// Bones 0 to 2 are hips, chest and head, then come the arms, from 9 the legs.
	if (first < 3 && first != 2) fitTrunk(build, rest, way);
	else if (first > 2 && first < 9) {
		fitArm(build, rest);
		if (build.clear > 0.0)
			hangClear(build, smoothstep(0.75, 0.95, boneOf(p, first < ${B.upperR} ? ${B.foreL} : ${B.foreR})[1].y), rest);
	} else if (first < 15 && first != 2) fitLeg(build, rest);
	if (first == ${B.footL} || first == ${B.footR}) {
		// Toes point ahead or outwards, by everybody's own habit.
		float side = first == ${B.footL} ? 1.0 : -1.0, out_ = 0.24 * fract(p.looks.x * 31.0) - 0.07;
		vec3 ankle = vec3(-side * ${JOINT.footR[0]}, 0.0, 0.0);
		fitLeg(build, ankle);
		rest = ankle + facing(rest - ankle, -side * out_);
		way = facing(way, -side * out_);
	}
	bool turns = first < 3 || second == 2 || knowsHead(b.x, first, a.y) > 0.5;
	vec2 most = turns ? gaze(p.looks.x, p.phase, p.holds, p.umbrella) : vec2(0.0);
	if (first == 2 || second == 2) {
		float throat = throatAt(rest);
		// Not a dog's: those are low.
		if (rest.y > 1.3) {
			ownFace(p.looks.x, b.x, lidsOf(p), mouthOf(p), rest, way);
			carriedHead(build.girth, p.looks.x, rest);
		}
		rest = mix(rest, NECK + (rest - NECK) * p.looks.z, smoothstep(1.46, 1.53, rest.y) * (1.0 - throat));
		vec2 to = most * (first == 2 ? 1.0 - b.z : b.z) * step(1.2, rest.y);
		rest = NECK + turnHead(rest - NECK, to);
		way = turnHead(way, to);
	}
	mat4 m = boneOf(p, first);
	bodyBend = 0.0;
	if (b.z > 0.004) {
		mat4 other = boneOf(p, second);
		bodyBend = (1.0 - dot(m[1].xyz, other[1].xyz)) * 4.0 * b.z * (1.0 - b.z);
		m = m * (1.0 - b.z) + other * b.z;
	}
	if (first == ${B.thighL} && second == ${B.thighR}) sitOn(p, b.z, rest, m);
	place = (m * vec4(rest, 1.0)).xyz;
	if (knowsHead(b.x, first, a.y) > 0.5) headOver(p, most, place);
	if (first == ${B.held} && p.umbrella) {
		// Its stick goes along with the hand of whoever has broader shoulders.
		vec3 hand = PALM;
		fitArm(build, hand);
		place += mat3(boneOf(p, ${B.handR})) * (hand - PALM);
	}
	normal = normalize(mat3(m) * way);
	if (first < 9 || first > 14) lean(build, p.holds, place, normal);
	place *= p.scale;
}
/** How far elbow, knee or waist are bent, 0 straight to 1 at a right angle: folds of a whole limb. */
float limbBend(Person p, int bone) {
	int upper = bone > ${B.head} && bone < ${B.thighL} ? (bone < ${B.upperR} ? ${B.upperL} : ${B.upperR})
		: bone > ${B.handR} && bone < ${B.prop} ? (bone < ${B.thighR} ? ${B.thighL} : ${B.thighR}) : ${B.hips};
	return 1.0 - dot(boneOf(p, upper)[1].xyz, boneOf(p, upper + 1)[1].xyz);
}
`;

export const PERSON_VERTEX = `${READ_LIBRARY}${BUILD}${WHERE}${POSE}`;
export { WIDTH };
