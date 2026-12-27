// What one spectator does at a second, worked out on the graphics card: near bodies, far pictures
// and shadows all ask this one function, so nobody changes when one comes closer. A row of the
// table says who they are; a handful of numbers for the whole stadium says what goes on.
import { BUILD } from '../../people/build';
import { READ_LIBRARY } from '../../people/library';
import { B } from '../../people/motion/bones';
import { CLIPS, clip, ON_FEET } from './clips';
import { BLOCK, KNUCKLES } from './hand';

/** Texels of a person's row, and people beside each other in the table. */
export const PER_FAN = 6;
export const FAN_ROW = 256;

/** What somebody has with them, as bits of the second row's first number. */
export const KIT = { cup: 1, phone: 2, mover: 4 } as const;
/** Bits of the last number: how they are dressed, for paint and far pictures. */
export const WEARS = {
	gloves: 1,
	light: 2,
	poncho: 4,
	hat: 8,
	scarf: 16,
	vest: 32,
	hood: 64
} as const;
/** Paints of the stadium's own things; the city's end at 13. */
export const PAINTS = { scarf: 14, cup: 15, phone: 16, vest: 17, drum: 18, flag: 19 } as const;

const c = (name: string) => clip(name);

export const FAN = /* glsl */ `
uniform highp sampler2D uFans;
uniform highp sampler2D uPoses;
/** Second of the clock that beats are counted by; heat, goals and songs of either side. */
uniform vec2 uHeat, uGoal;
uniform vec4 uSong[2];
uniform float uApplause, uPause;
/** A wave that runs round the ground: where it is, as an angle, and how many join in. */
uniform vec2 uWave;
/** The ball, w 1 while it is played; the visitor on a seat, w how fresh that is. */
uniform vec4 uBall, uVisitor;
const vec4 CLIPS[${CLIPS.length}] = vec4[${CLIPS.length}](${CLIPS.map(
	(k) => `vec4(${k.row}.0, ${k.poses}.0, ${k.seconds.toFixed(3)}, 0.0)`
).join(', ')});
struct Fan {
	vec3 at;
	float heading;
	/** Two movements and the share of the second, with their phases. */
	int a, b;
	float w, pa, pb;
	float scale;
	/** Which of the two one sees most of. */
	int most;
	/** Share of the sky over the place. */
	float sky;
	vec4 looks;
};
vec4 row(int id, int n) {
	return texelFetch(uFans, ivec2((id % ${FAN_ROW}) * ${PER_FAN} + n, id / ${FAN_ROW}), 0);
}
float luck(float seed, float n) { return fract(sin(seed * 913.7 + n * 47.31) * 43758.5453); }

/** What somebody does while nothing happens. */
int idle(bool seat, int kit, float h, float g) {
	if (seat && g > uPause * 0.5) {
		if (h < 0.34) return ${c('sit')};
		if (h < 0.54) return ${c('lean')};
		if (h < 0.7) return ${c('sitFold')};
		if (h < 0.78) return ${c('sitPoint')};
		if (h < 0.92) return (kit & ${KIT.cup}) > 0 ? ${c('sitDrink')} : ${c('sit')};
		return (kit & ${KIT.phone}) > 0 ? ${c('sitPhone')} : ${c('lean')};
	}
	if (h < 0.3) return ${c('stand')};
	if (h < 0.48) return ${c('folded')};
	if (h < 0.66) return ${c('pockets')};
	if (h < 0.76) return ${c('talk')};
	if (h < 0.92) return (kit & ${KIT.cup}) > 0 ? ${c('drink')} : ${c('stand')};
	return (kit & ${KIT.phone}) > 0 ? ${c('film')} : ${c('folded')};
}
/** Takes the stronger of two movements. */
void rather(inout int act, inout float w, int other, float much) {
	if (much > w) { act = other; w = much; }
}
Fan fanAt(int id) {
	vec4 a = row(id, 0), b = row(id, 1), c = row(id, 2);
	Fan p;
	p.at = a.xyz;
	p.heading = a.w;
	p.scale = c.x;
	p.sky = c.z;
	p.looks = row(id, 5);
	float seed = p.looks.x;
	int kit = int(b.x);
	int fixed_ = kit / 64 - 1;
	kit %= 64;
	if (fixed_ >= 0) {
		p.a = p.b = p.most = fixed_;
		p.w = 0.0;
		p.pa = p.pb = fixed_ == ${c('walk')} || fixed_ == ${c('carry')} ? c.w : uTime / CLIPS[fixed_].z + (fixed_ == ${c('drum')} ? 0.0 : seed);
		return p;
	}
	bool seat = b.y > 0.5;
	int side = int(b.z);
	float keen = b.w, r2 = luck(seed, 2.0), r3 = luck(seed, 3.0), r4 = luck(seed, 4.0), r5 = luck(seed, 5.0);
	// Every quarter of a minute one shifts, folds the arms, takes a sip.
	float span = 13.0 + 17.0 * r2;
	float slot = uTime / span + seed * 7.0;
	float n = mod(floor(slot), 997.0), into = fract(slot) * span;
	p.a = idle(seat, kit, luck(seed, n + 9.0), luck(seed, n + 1009.0));
	p.b = idle(seat, kit, luck(seed, n + 10.0), luck(seed, n + 1010.0));
	p.w = smoothstep(0.0, 1.0, into);
	int act = -1;
	float w = 0.0, hop = 0.0, jitter = 0.08;
	float own = side == 1 ? uGoal.y : side == 0 ? uGoal.x : min(uGoal.x, uGoal.y);
	float other = side == 1 ? uGoal.x : side == 0 ? uGoal.y : 9999.0;
	float late = r2 * 0.35 + c.y * 0.5;
	float joy = smoothstep(late, late + 0.4, own) * (1.0 - smoothstep(9.0 + 10.0 * r3, 10.0 + 14.0 * r3, own));
	if (side == 2) joy *= step(r4, 0.34);
	float grief = smoothstep(0.4 + r2, 1.4 + r2, other) * (1.0 - smoothstep(14.0 + 9.0 * r3, 18.0 + 10.0 * r3, other));
	float calm = (1.0 - joy) * (1.0 - grief);
	if (side < 2) {
		vec4 song = uSong[side];
		float member = step(r5, song.y * keen) * smoothstep(c.y * 0.55, c.y * 0.55 + 0.35, song.z) * calm;
		// Not everybody does the same: of ten singers four push their arms up, the others clap.
		int part = int(song.x);
		if (part == ${c('sing')}) part = r4 < 0.42 ? part : r4 < 0.72 ? ${c('clapUp')} : ${c('clap')};
		rather(act, w, part, member);
		hop = song.w * member;
	}
	rather(act, w, seat && r3 < 0.4 ? ${c('sitClap')} : ${c('clap')}, smoothstep(r5 * 0.85, r5 * 0.85 + 0.15, uApplause) * calm * step(r4, 0.86));
	float heat = side == 1 ? uHeat.y : side == 0 ? uHeat.x : 0.86 * max(uHeat.x, uHeat.y);
	float rise = smoothstep(0.0, 0.14, heat - 0.44 - 0.42 * r3) * calm;
	rather(act, w, r4 < 0.46 ? ${c('stand')} : r4 < 0.7 ? ${c('clap')} : r4 < 0.78 ? ${c('sing')} : ${c('aghast')}, rise * 1.02);
	if (w < 0.4 + 0.6 * joy) { hop *= 1.0 - joy; }
	float thanks = smoothstep(10.0, 16.0, own) * (1.0 - smoothstep(24.0, 34.0, own)) * step(r5, 0.7);
	rather(act, w, ${c('clap')}, thanks * (1.0 - joy));
	if (side != 1 && r5 < 0.9) {
		float behind = mod(atan(p.at.z, p.at.x) - uWave.x + 9.42477796, 6.28318531) - 3.14159265 + 0.05 * r3;
		rather(act, w, ${c('clapUp')}, uWave.y * calm * smoothstep(0.26, 0.1, abs(behind)));
	}
	if (r4 < 0.62) rather(act, w, r4 < 0.36 ? ${c('aghast')} : seat ? ${c('sitFold')} : ${c('folded')}, grief);
	rather(act, w, r4 < 0.8 ? ${c('cheer')} : ${c('clapUp')}, joy * 1.05);
	if (act == ${c('cheer')}) { hop = 0.24 * step(r5, 0.8); jitter = 1.0; }
	if (act >= 0 && w > 0.01) {
		p.a = p.w > 0.5 ? p.b : p.a;
		p.b = act;
		p.w = min(w, 1.0);
	} else act = -1;
	p.pa = uTime / CLIPS[p.a].z + seed * 13.0;
	p.pb = uTime / CLIPS[p.b].z + (act < 0 || act == ${c('stand')} ? seed * 13.0 : jitter * r3);
	p.most = p.w > 0.5 ? p.b : p.a;
	float up = mix(p.a >= ${ON_FEET} ? 1.0 : 0.0, p.b >= ${ON_FEET} ? 1.0 : 0.0, p.w);
	if (seat) {
		// Small ones sit as high as tall ones, so their feet hang; whoever rises steps before the shell.
		p.at.y += (1.0 - up) * max(0.52 * (1.0 - p.scale), 0.0);
		p.at += vec3(sin(p.heading), 0.0, -cos(p.heading)) * 0.25 * up;
	}
	p.at.y += hop * p.w * max(cos(p.pb * 6.2831853), 0.0) * (0.7 + 0.5 * r3);
	return p;
}
/** Where somebody looks, to the right and up: after the ball, or about, or at the visitor. */
vec2 gazeOf(Fan p) {
	if (p.most == ${c('sitPhone')} || p.most == ${c('walk')} || p.most == ${c('carry')}) return vec2(0.0);
	float seed = p.looks.x, t = uTime * 0.13 + seed * 41.0;
	float s = 0.5 * sin(t) + 0.5 * sin(t * 2.3 + 1.0);
	vec2 to = vec2(sign(s) * 0.75 * smoothstep(0.35, 0.8, abs(s)), 0.05 * sin(t * 1.7) - 0.06);
	vec2 d = uBall.xz - p.at.xz;
	if (uBall.w > 0.5 && fract(seed * 77.0 + floor(uTime / 5.0 + seed * 9.0) * 0.317) < 0.88) {
		float yaw = mod(atan(d.x, -d.y) - p.heading + 9.42477796, 6.28318531) - 3.14159265;
		to = vec2(clamp(yaw, -1.15, 1.15), clamp(atan(uBall.y - p.at.y - 1.3, length(d)), -0.5, 0.3));
	}
	vec2 v = uVisitor.xz - p.at.xz;
	float near = uVisitor.w * smoothstep(1.9, 1.2, length(v)) * step(0.2, length(v)) * step(abs(uVisitor.y - p.at.y), 0.7);
	if (near > 0.0) {
		float yaw = mod(atan(v.x, -v.y) - p.heading + 9.42477796, 6.28318531) - 3.14159265;
		to = mix(to, vec2(clamp(yaw, -1.0, 1.0), -0.05), near);
	}
	return to;
}`;

/** Bones of the two movements, and a corner of a model on the body they make. */
export const BODY = /* glsl */ `
mat4 rowBone(int r, int bone) {
	int x = bone * 3;
	return transpose(mat4(texelFetch(uPoses, ivec2(x, r), 0), texelFetch(uPoses, ivec2(x + 1, r), 0),
		texelFetch(uPoses, ivec2(x + 2, r), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 moving(int which, float phase, int bone) {
	vec4 k = CLIPS[which];
	float at = fract(phase) * k.y, whole = floor(at);
	mat4 a = rowBone(int(k.x + whole), bone);
	mat4 b = rowBone(int(k.x + mod(whole + 1.0, k.y)), bone);
	return a + (b - a) * (at - whole);
}
mat4 boneOf(Fan p, int bone) {
	if (bone == ${B.held}) return moving(p.most, p.most == p.a ? p.pa : p.pb, bone);
	if (bone == ${B.prop}) bone = ${B.hips};
	if (p.w < 0.01) return moving(p.a, p.pa, bone);
	if (p.w > 0.99) return moving(p.b, p.pb, bone);
	mat4 a = moving(p.a, p.pa, bone);
	return a + (moving(p.b, p.pb, bone) - a) * p.w;
}
/** Cloth on a pole: waves run from the stick to the free edge and grow on the way. */
void flutter(inout vec3 r, inout vec3 n, float seed) {
	float u = r.x / 2.6, t = uTime * 5.2 + seed * 40.0;
	float a = u * 7.0 - t + r.y * 0.9, b = u * 12.0 - t * 1.6 - r.y * 1.4;
	r.z += 0.24 * u * sin(a) + 0.07 * u * sin(b);
	n = normalize(vec3(-(0.24 * (sin(a) + 7.0 * u * cos(a)) + 0.07 * (sin(b) + 12.0 * u * cos(b))) / 2.6, 0.0, 1.0));
	r.y -= 0.16 * u * u;
	r.x *= 0.95;
}
/** Fingers roll in from the knuckles on, and the thumb lies down over them: a fist. */
void fist(float side, bool block, inout vec3 r, inout vec3 n) {
	const float R = 0.0168;
	float mid = 0.194 - (0.89 - r.y) * 0.07, off = side * r.x - mid;
	if (block) {
		// From ten metres on, four fingers in one piece: short and thick instead of rolled.
		float t = clamp((${KNUCKLES} - r.y) / 0.08, 0.0, 1.0);
		r = vec3(side * (mid - 0.013 * t + off * mix(1.0, 3.0, t)), ${KNUCKLES} - 0.026 * t, r.z * mix(1.0, 1.2, t));
		return;
	}
	if (r.z < -0.0425 || r.y > ${KNUCKLES}) {
		float t = smoothstep(0.86, 0.79, r.y) * step(r.z, -0.02);
		r += vec3(-side * 0.026 * t, 0.012 * t, 0.018 * t);
		return;
	}
	float a = min(${KNUCKLES} - r.y, 0.07) / R, c = cos(a), s = sin(a);
	r.x = side * (0.1885 - R * (1.0 - c) + off * c);
	r.y = ${KNUCKLES} - R * s - off * s;
	n = vec3(side * (n.x * side * c + n.y * s), -n.x * side * s + n.y * c, n.z);
}
/** Who shows closed hands: all who sing with their arms, and most of those who cheer. */
bool clenched(Fan p) {
	return p.most == ${c('sing')} || (p.most == ${c('cheer')} && fract(p.looks.x * 31.7) < 0.75);
}
float bodyBend = 0.0;
void bodyAt(Fan p, vec2 gaze, vec4 a, vec4 b, out vec3 place, out vec3 normal) {
	int bones = int(b.y), first = bones % 32, second = bones / 32, paint = int(b.x);
	vec3 rest = a.xyz, way = unpackNormal(a.w);
	Build build = buildOf(p.looks.y);
	if (paint == ${PAINTS.flag}) flutter(rest, way, p.looks.x);
	if (paint == 0 && (first == ${B.handL} || first == ${B.handR}) && clenched(p))
		fist(first == ${B.handR} ? 1.0 : -1.0, second == ${BLOCK}, rest, way);
	if (first < 3 && first != 2) fitTrunk(build, rest, way);
	else if (first > 2 && first < 9) {
		fitArm(build, rest);
		// As in the street, an arm that hangs keeps off broad hips.
		if (build.clear > 0.0)
			hangClear(build, smoothstep(0.75, 0.95, boneOf(p, first < ${B.upperR} ? ${B.foreL} : ${B.foreR})[1].y), rest);
	} else if (first < 15 && first != 2) fitLeg(build, rest);
	if (first == 2 || second == 2) {
		// A face of their own, that blinks; two in three have something to say about the game.
		if (rest.y > 1.3 && paint != ${PAINTS.flag}) {
			float talks = step(0.35, fract(p.looks.x * 19.7)) * speechOf(p.looks.x, uTime);
			if (paint != ${PAINTS.scarf}) ownFace(p.looks.x, b.x, blinkOf(p.looks.x, uTime), talks, rest, way);
			carriedHead(build.girth, p.looks.x, rest);
		}
		rest = mix(rest, NECK + (rest - NECK) * p.looks.z, smoothstep(1.46, 1.53, rest.y));
		vec2 to = gaze * (first == 2 ? 1.0 - b.z : b.z) * step(1.2, rest.y);
		rest = NECK + turnHead(rest - NECK, to);
		way = turnHead(way, to);
	}
	mat4 m = boneOf(p, first);
	if (b.z > 0.004) {
		mat4 other = boneOf(p, second);
		bodyBend = (1.0 - dot(m[1].xyz, other[1].xyz)) * 4.0 * b.z * (1.0 - b.z);
		m = m * (1.0 - b.z) + other * b.z;
	}
	place = (m * vec4(rest, 1.0)).xyz;
	normal = normalize(mat3(m) * way + vec3(0.0, 1e-5, 0.0));
	if (first < 9 || first > 14) lean(build, 0, place, normal);
	place *= p.scale;
	// A thing nobody has in hand right now is not there; the scarf is round the neck or held up.
	bool gone = paint == ${PAINTS.cup} && p.most != ${c('sitDrink')} && p.most != ${c('drink')} && p.most != ${c('carry')};
	gone = gone || (paint == ${PAINTS.phone} && p.most != ${c('sitPhone')} && p.most != ${c('film')});
	gone = gone || (paint == ${PAINTS.scarf} && first != ${B.held} && p.most == ${c('scarf')});
	if (gone) place = vec3(0.0);
}
vec3 facing(vec3 v, float heading) {
	float c = cos(heading), s = sin(heading);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}`;

export const FAN_VERTEX = `${READ_LIBRARY}${BUILD}${FAN}${BODY}`;
