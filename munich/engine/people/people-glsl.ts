// The one piece of shader code that knows where a person is and how they stand at a second. The
// near bodies, the far pictures and the shadows under everyone's feet all use it, so a person who
// comes closer does not jump. `whereIs` in table.ts is the same sum in TypeScript.
import { READ_LIBRARY } from './library';
import { JOINT } from './motion/bones';
import { type Clip, CLIPS, HOLDS, WIDTH } from './motion/clips';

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
uniform float uCrowd[8];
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

const HEAD = JOINT.head.map((v) => v.toFixed(3)).join(', ');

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
mat4 boneOf(Person p, int bone) {
	vec3 clip = CLIPS[p.clip];
	// Codes of the arms: 0 is none, else the number of the hold plus one; left above, right below.
	int own = 0;
	if (bone >= 3 && bone <= 5) own = p.holds / 16;
	else if (bone >= 6 && bone <= 8) own = p.umbrella ? 1 : p.holds % 16;
	else if (bone == 16) own = 1;
	if (own == 0) return moving(clip, p.phase, bone);
	vec3 arms = HOLDS[own - 1];
	float beat = p.clip < 3 ? p.phase * clip.z / arms.z : p.phase * clip.z / arms.z;
	return moving(clip, p.phase, 1) * moving(arms, beat, bone);
}
void bodyAt(Person p, vec4 a, vec4 b, out vec3 place, out vec3 normal) {
	int bones = int(b.y);
	vec3 rest = a.xyz;
	int first = bones % 32;
	if (first == 2 || bones / 32 == 2) rest = mix(rest, vec3(${HEAD}) + (rest - vec3(${HEAD})) * p.looks.z,
		smoothstep(1.46, 1.53, rest.y));
	else if (first < 15) rest.xz *= p.looks.y;
	mat4 m = boneOf(p, first);
	if (b.z > 0.004) m = m * (1.0 - b.z) + boneOf(p, bones / 32) * b.z;
	place = (m * vec4(rest, 1.0)).xyz * p.scale;
	normal = normalize(mat3(m) * unpackNormal(a.w));
}
vec3 facing(vec3 v, float heading) {
	float c = cos(heading), s = sin(heading);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
`;

export const PERSON_VERTEX = `${READ_LIBRARY}${WHERE}${POSE}`;
export { WIDTH };
