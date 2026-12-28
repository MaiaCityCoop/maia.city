// The city's people in the seats of the rides: they stand on no ground but hang in a body that
// turns over, so each of them has a whole matrix, and a pose of the seat in place of a walk. Skin,
// hair and clothes stay the city's.
import { BUILD } from '../../../people/build';
import { READ_LIBRARY } from '../../../people/library';
import { B } from '../../../people/motion/bones';
import { PEOPLE_ROW, PER_PERSON, PERSON_VERTEX, POSE } from '../../../people/people-glsl';
import { DOWN, KNUCKLE } from './grips';

/** Texels one seat takes: the matrix, then the rows of the pose and what the face does. */
export const PER_SEAT = 4;

const WHERE = /* glsl */ `
uniform highp sampler2D uPeople;
uniform highp sampler2D uSeats;
uniform highp sampler2D uPoses;
struct Person {
	vec3 at;
	float heading;
	/** For the glances of the head. */
	float phase;
	int clip;
	int holds;
	float scale;
	bool here;
	bool umbrella;
	vec4 looks;
	/** From one row of the table of poses to another, and how wide the mouth is open. */
	float rowA, rowB, mixed, cries;
};
vec4 row(int person, int n) {
	return texelFetch(uPeople, ivec2((person % ${PEOPLE_ROW}) * ${PER_PERSON} + n, person / ${PEOPLE_ROW}), 0);
}
vec4 seatRow(int person, int n) {
	return texelFetch(uSeats, ivec2((person % ${PEOPLE_ROW}) * ${PER_SEAT} + n, person / ${PEOPLE_ROW}), 0);
}
Person personAt(int id, float time) {
	Person p;
	vec4 does = seatRow(id, 3);
	p.at = vec3(seatRow(id, 0).w, seatRow(id, 1).w, seatRow(id, 2).w);
	p.looks = row(id, 5);
	p.scale = row(id, 2).x;
	p.heading = 0.0;
	p.phase = time / 9.0 + p.looks.x * 7.0;
	p.clip = p.holds = 0;
	p.here = true;
	p.umbrella = false;
	p.rowA = does.x;
	p.rowB = does.y;
	p.mixed = does.z;
	p.cries = does.w;
	return p;
}
vec4 lineOf(Person p, int x) {
	vec4 a = texelFetch(uPoses, ivec2(x, int(p.rowA)), 0);
	return p.mixed > 0.002 ? mix(a, texelFetch(uPoses, ivec2(x, int(p.rowB)), 0), p.mixed) : a;
}
mat4 boneOf(Person p, int bone) {
	return transpose(mat4(lineOf(p, bone * 3), lineOf(p, bone * 3 + 1), lineOf(p, bone * 3 + 2),
		vec4(0.0, 0.0, 0.0, 1.0)));
}
/** Fingers have no bones: past their roots a hand that holds something is wound onto a circle round
 * it. How tight and how wide comes with the pose (grips.ts), so a hand opens as the arm goes up. */
void clasp(Person p, int bone, inout vec3 r, inout vec3 way) {
	if ((bone != ${B.handL} && bone != ${B.handR}) || r.y > ${KNUCKLE.y.toFixed(4)} || r.z < ${KNUCKLE.thumb.toFixed(4)}) return;
	vec4 held = lineOf(p, ${B.held * 3});
	if (held.x < 0.02) return;
	float side = bone == ${B.handR} ? 1.0 : -1.0, wide = held.y / held.x;
	float down = ${KNUCKLE.y.toFixed(4)} - r.y;
	// Half closed is how the model's fingers hang; only their thickness is kept of that.
	float off = clamp(side * r.x - ${KNUCKLE.x.toFixed(4)} + 0.42 * down, -0.012, 0.012);
	float turn = min(down / wide, 2.7), over = down - turn * wide;
	float c = cos(turn), s = sin(turn);
	r.x = side * (${KNUCKLE.x.toFixed(4)} - wide + (wide + off) * c - over * s);
	r.y = ${KNUCKLE.y.toFixed(4)} - (wide + off) * s - over * c;
	way.xy = vec2(side * (c * side * way.x + s * way.y), c * way.y - s * side * way.x);
}
/** Wide eyes on the way down, and a mouth that shouts then and laughs at other times. */
float lidsOf(Person p) { return blinkOf(p.looks.x, uTime) * (1.0 - p.cries); }
float mouthOf(Person p) { return p.cries * (0.75 + 0.25 * sin(uTime * 7.0 + p.looks.x * 40.0)); }
/** From the standing body's own metres into the seat, and with it into the city. */
vec3 seated(int id, vec3 v, float is) {
	vec4 at = vec4(-v.x, v.y - is * ${DOWN} * row(id, 2).x, -v.z, is);
	return vec3(dot(seatRow(id, 0), at), dot(seatRow(id, 1), at), dot(seatRow(id, 2), at));
}
/** The wind of the fast stretches takes loose hair back and up, the more the longer it is. */
void blown(Person p, vec4 rest, vec4 what, inout vec3 place) {
	float loose = 1.6 - rest.y;
	if (p.cries < 0.01 || int(what.x) != 1 || loose < 0.0) return;
	float beat = sin(uTime * 19.0 + rest.y * 31.0 + p.looks.x * 9.0) * sin(uTime * 7.3 + rest.x * 23.0);
	place += p.cries * loose * vec3(0.18 * beat, 0.35 + 0.2 * beat, 0.75 + 0.2 * beat);
}
`;

/** What of the city's people was no longer found: the gate looks here. */
export const missed = new Set<string>();
function swap(text: string, from: string, to: string): string {
	if (!text.includes(from)) missed.add(from.slice(0, 60));
	return text.replace(from, () => to);
}
/** The city's people from where they begin to sit. */
function sits(): string {
	const at = POSE.indexOf('void sitOn(');
	if (at < 0) missed.add('void sitOn(');
	return POSE.slice(Math.max(at, 0));
}
const SEATED = `${READ_LIBRARY}${BUILD}${WHERE}${sits()}`;

/** Seats those of whom a shader for the street tells. */
export function inSeats(vertexShader: string): string {
	let own = swap(vertexShader, PERSON_VERTEX, SEATED);
	const rest = 'vec3 rest = a.xyz, way = unpackNormal(a.w);';
	own = swap(own, rest, `${rest}\n	clasp(p, first, rest, way);`);
	const placed = 'bodyAt(p, a, b, place, turned);';
	own = swap(own, placed, `${placed}\n	blown(p, a, b, place);`);
	own = swap(own, 'p.at + facing(place, p.heading)', 'seated(id, place, 1.0)');
	return swap(own, 'facing(turned, p.heading)', 'normalize(seated(id, turned, 0.0))');
}
/** Nobody here is bored: a smile, and red cheeks from the wind. */
export const inMood = (fragmentShader: string): string =>
	swap(
		fragmentShader,
		'vec4 moodOf() { return vec4(0.0); }',
		'vec4 moodOf() { return vec4(0.0, 0.0, 0.18, 0.75); }'
	);
