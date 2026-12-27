// One blade in the shader: where it stands, how it bends, and what the light does to it.
import { NEAREST, OVERLAP } from './rings';

/** Sun on a blade is asked for once per corner, in the city's own shadow maps, with two looks: a
 * blade is thinner than a shadow's edge. */
export const SHADOW = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
	uniform highp sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
	uniform mat4 uCascade[4];
	uniform vec4 uCascadeSize[4];
	float sunOn(vec3 at, vec2 dice) {
		for (int i = 0; i < 4; i++) {
			vec3 there = (uCascade[i] * vec4(at, 1.0)).xyz;
			vec2 off = abs(there.xy - 0.5);
			if (max(off.x, off.y) > 0.47 || there.z > 1.0) continue;
			float texel = uCascadeSize[i].x, deep = uCascadeSize[i].y;
			vec2 wide = (dice - 0.5) * (2.5 / uCascadeSize[i].z + 0.12 / (texel * uCascadeSize[i].z));
			float z = there.z - (texel * 1.5 + 0.02) / deep;
			vec2 tile = vec2(i & 1, i >> 1);
			vec2 a = (clamp(there.xy + wide, 0.0015, 0.9985) + tile) * 0.5;
			vec2 b = (clamp(there.xy - wide.yx, 0.0015, 0.9985) + tile) * 0.5;
			return 0.5 * (textureLod(directionalShadowMap[0], vec3(a, z), 0.0)
				+ textureLod(directionalShadowMap[0], vec3(b, z), 0.0));
		}
		return 1.0;
	}
#else
	float sunOn(vec3 at, vec2 dice) { return 1.0; }
#endif
`;

/** The ground's height between four points of the window, as the meshes have it. */
export const FLOOR = /* glsl */ `
uniform highp sampler2D uFloor;
float floorAt(vec2 p) {
	vec2 q = p / 0.5 - 0.5;
	ivec2 i = ivec2(floor(q));
	vec2 f = q - vec2(i);
	float a = texelFetch(uFloor, i & 255, 0).r, b = texelFetch(uFloor, (i + ivec2(1, 0)) & 255, 0).r;
	float c = texelFetch(uFloor, (i + ivec2(0, 1)) & 255, 0).r, d = texelFetch(uFloor, (i + 1) & 255, 0).r;
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

/** Shared by blades and flowers: which part of the plants at a distance this ring draws. */
export const RINGS = /* glsl */ `
float ringRamp(float edge, float d) {
	return edge <= 0.0 ? 1.0 : clamp((d * ${OVERLAP} - edge) / (edge * ${(OVERLAP - 1).toFixed(4)}), 0.0, 1.0);
}
/** Plants wanted on a square metre at a distance, from this ring alone. */
float wanted(float d, float many, float reach, vec2 ring) {
	float left = 1.0 - clamp((d - reach * 0.22) / (reach * 0.78), 0.0, 1.0);
	float near_ = max(d, ${NEAREST.toFixed(1)});
	return many / (near_ * near_) * left * sqrt(left)
		* ringRamp(ring.x, d) * (1.0 - ringRamp(ring.y, d));
}
vec4 dice4(vec2 p) {
	vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
	q += dot(q, q.wzxy + 33.33);
	return fract((q.xxyz + q.yzzw) * q.zywx);
}
/** Where the wind pushes something at a place: gusts run over the grass with it. */
vec2 windAt(vec2 p, float dice) {
	float speed = length(uWind);
	if (speed < 0.01) return vec2(0.0);
	vec2 to = uWind / speed;
	vec2 run = p - uWind * uTime * 0.75;
	float gust = textureLod(uPatches, run / 61.0, 0.0).g * 0.7 + textureLod(uPatches, run / 17.0, 0.0).r * 0.5;
	float shake = sin(uTime * (3.1 + 2.0 * dice) + dice * 40.0 + dot(p, to) * 1.7);
	float push = min(speed / 14.0, 1.2);
	return to * push * (gust * gust * 1.5 + 0.12 * shake) + vec2(-to.y, to.x) * push * 0.1 * shake;
}
`;

/** Gives rootAt, bladeAt (from the base), bladeOut (the side it faces) and all the varyings. */
export const PLACE = /* glsl */ `
	vec2 rel = iSquare.xy + fract(seed.xy + vec2(iSquare.w, fract(iSquare.w * 7.31))) * iSquare.z;
	vec2 rootAt = uBase.xz + rel;
	float ground = floorAt(rootAt);
	vec3 bladeAt = vec3(rel.x, ground - uBase.y, rel.y);
	vec3 bladeOut = vec3(0.0, 1.0, 0.0);
	float d = distance(bladeAt + uBase, uMeadowEye);
	float want = wanted(d, uMany.x, uMany.y, iRing.xy) * iSquare.z * iSquare.z;
	bool gone = joint.z > want;
	if (!gone) {
		Green g = greenAt(rootAt);
		Sward s = swardAt(rootAt, g);
		vec4 dice = dice4(rootAt * 37.0 + seed.zw * 19.0);
		vec4 more = dice4(dice.zw * 91.0 + seed.wz * 53.0);
		float grow = clamp((want * s.cover - joint.z) / (want * 0.12 + 1.0), 0.0, 1.0);
		gone = grow <= 0.0;
		// Culms: few, straight, half as high again, with a brown panicle.
		float culm = step(more.w, s.stalks * (1.0 - s.clover)) * step(0.02, uYear.y - 0.6);
		bool dead = more.x < s.dead;
		float tall = s.tall * mix(0.5 + 0.95 * dice.x, 1.35 + 0.5 * dice.x, culm) * grow
			* (dead ? 0.72 : 1.0);
		float bend = mix(0.25 + 1.6 * dice.y * dice.y, 0.12 + 0.3 * dice.y, culm);
		bend += uYear.z * 0.7 * more.y + (dead ? 0.5 * more.y : 0.0) + 0.5 * smoothstep(0.1, 0.5, g.wear);
		float lean = mix(0.08 + 0.62 * dice.w * dice.w, 0.05, culm);
		float turn = dice.z * 6.2831853;
		vec2 to = vec2(cos(turn), sin(turn));
		if (g.mow > 0.0) {
			// The mower's roller lays every line the way it drove.
			float way = (g.mow * 255.0 - 1.0) / 254.0 * 3.14159265;
			to = normalize(to + vec2(cos(way), sin(way)) * s.line * 0.8 + 1e-3);
		}
		float t = joint.y;
		// A blade is a piece of a circle: its length stays, whatever bends it.
		float a0 = lean, a1 = lean + bend * t;
		float out_ = (cos(a0) - cos(a1)) / bend, up_ = (sin(a1) - sin(a0)) / bend;
		vec3 along = vec3(to.x * sin(a1), cos(a1), to.y * sin(a1));
		vec2 blown = windAt(rootAt, dice.w) * t * t * mix(1.0, 1.3, culm);
		vec3 point = vec3(to.x * out_ + blown.x, up_, to.y * out_ + blown.y);
		point.y -= min(dot(blown, blown) * 0.5, point.y * 0.7);
		vec3 side = vec3(-to.y, 0.0, to.x);
		// Far away a blade may not hide by turning its edge: there it stands for many others.
		vec3 look = normalize(bladeAt + uBase - uMeadowEye);
		vec3 across = normalize(vec3(-look.z, 0.0, look.x) + 1e-4);
		float far_ = smoothstep(3.0, 9.0, d);
		if (dot(across, side) < 0.0) across = -across;
		side = normalize(mix(side, across, far_ * 0.85));
		float wide = max(s.wide * (0.7 + 0.6 * more.z) * (dead ? 0.8 : 1.0), uPixel * d);
		wide *= mix(1.0, t > 0.7 ? 1.0 : 0.35, culm * (1.0 - far_));
		float slim = joint.x == 0.0 ? 0.0 : 1.0 - 0.62 * t * t;
		bladeAt += point * tall + side * (joint.x * slim * wide * 0.5);
		bladeAt.y -= 0.006;
		bladeOut = normalize(cross(side, along));
		// How deep in the sward this corner lies, and how much sky and sun come down to it.
		float high = point.y * tall / max(s.tall, 0.004);
		float deep = clamp(1.0 - high * 0.72, 0.0, 1.0);
		// Metres over the snow, in units of its soft upper edge; without snow, far over it.
		float lying = snowDeep(rootAt);
		float over = lying > 0.0 ? (point.y * tall - lying) / 0.012 : 9.0;
		float thick = 1.5 * s.cover * (1.0 - 0.5 * smoothstep(0.1, 0.5, g.wear));
		vDeep = vec4(exp(-0.35 * thick * deep * deep / max(uLamp.y, 0.1)),
			mix(1.0, 0.55, smoothstep(0.0, 0.9, deep)), far_, over);
		vSun = sunOn(bladeAt + uBase + uLamp * 0.03, more.yz);
		vec3 leaf = s.leaf * (0.72 + 0.8 * dice.x) * mix(vec3(0.94, 1.0, 1.05), vec3(1.22, 1.06, 0.8), more.z);
		vec3 through = s.through * (0.85 + 0.6 * dice.x);
		vec3 straw = s.straw * (0.55 + 0.6 * more.y);
		// The foot of a blade is pale, its tip often brown where it was cut.
		float tip = smoothstep(0.82, 1.0, t) * step(0.55, more.z) * (0.3 + s.dead);
		float dry = dead ? 1.0 : max(tip, 0.5 * smoothstep(0.35, 0.0, t));
		dry = max(dry, culm * mix(0.35, 0.75, smoothstep(0.6, 0.8, t)));
		vLeaf = mix(leaf, straw, dry);
		vThrough = mix(through, straw * 0.35, dry);
		vLeaf *= 1.0 - 0.28 * uWet;
		// Frost grows on edges and tips, and more in hollows than under trees.
		float frost = uFrost * (1.0 - 0.8 * g.shade) * (0.35 + 0.65 * t) * (0.55 + 0.6 * more.y);
		vLeaf = mix(vLeaf, vec3(0.62, 0.68, 0.74), clamp(frost, 0.0, 0.85));
		vThrough *= 1.0 - 0.8 * clamp(frost, 0.0, 1.0);
		vSide = side * joint.x;
	}
	if (gone) bladeAt = vec3(0.0, -9.0, 0.0);
`;
