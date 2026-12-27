// Flowers, clover and fallen things: one small bowl each, whose outline and picture are worked out
// in the shader. What stands on a spot follows from the same patches as the grass around it.

/** The kinds in the order of bloomAt() in sward.ts; the sown ones are four more. */
export const SHAPE = {
	daisy: 0,
	dandelion: 1,
	clock: 2,
	clover: 3,
	leaf: 4,
	poppy: 5,
	fallen: 6,
	feather: 7,
	cornflower: 8,
	oxeye: 9,
	buttercup: 10
} as const;
type Shape = keyof typeof SHAPE;

/** Metres across, height over the leaves around, how deep the bowl is (a dome below 0), tilt. */
const BUILD: Record<Shape, readonly [number, number, number, number]> = {
	daisy: [0.023, 0.018, 0.12, 0.35],
	dandelion: [0.036, 0.03, -0.25, 0.3],
	clock: [0.044, 0.09, -0.9, 0.1],
	clover: [0.022, 0.02, -0.85, 0.2],
	leaf: [0.025, 0.0, 0.18, 0.5],
	poppy: [0.066, 0.12, 0.45, 0.5],
	fallen: [0.075, -0.004, 0.12, 0.7],
	feather: [0.034, -0.006, 0.1, 0.5],
	cornflower: [0.036, 0.16, 0.3, 0.4],
	oxeye: [0.046, 0.14, 0.08, 0.4],
	buttercup: [0.024, 0.08, 0.5, 0.4]
};
const table = Object.values(BUILD)
	.map((row) => `vec4(${row.map((v) => v.toFixed(4)).join(', ')})`)
	.join(',\n\t');

export const FLOWER_CORNERS = /* glsl */ `
attribute vec4 seed;
#define joint position
const vec4 BUILD[${Object.keys(BUILD).length}] = vec4[](
	${table}
);
`;

/** joint: x and y on the bowl (-1 to 1), z the flower's number; on a stalk x is 3 and more. */
export const FLOWER_PLACE = /* glsl */ `
	vec2 rel = iSquare.xy + fract(seed.xy + vec2(iSquare.w, fract(iSquare.w * 7.31))) * iSquare.z;
	vec2 rootAt = uBase.xz + rel;
	vec3 bladeAt = vec3(rel.x, floorAt(rootAt) - uBase.y, rel.y);
	vec3 bladeOut = vec3(0.0, 1.0, 0.0);
	float d = distance(bladeAt + uBase, uMeadowEye);
	float room = iSquare.z * iSquare.z;
	vec4 dice = dice4(rootAt * 41.0 + seed.zw * 23.0);
	float nth = joint.z + dice.x;
	float want = wanted(d, uMany.x, uMany.y, iRing.xy) * room;
	bool gone = nth > want;
	if (!gone) {
		Green g = greenAt(rootAt);
		Sward s = swardAt(rootAt, g);
		vec4 wild, others;
		bloomAt(rootAt, g, s, wild, others);
		others.x *= 1.0 - smoothstep(7.0, 12.0, d);
		float all = dot(wild + others, vec4(1.0));
		// Two neighbouring rings share the flowers as they share the blades.
		float share = ringRamp(iRing.x, d) * (1.0 - ringRamp(iRing.y, d));
		float left = min(all * room * share, want);
		float grow = clamp((left - nth) * 3.0 + 0.35, 0.0, 1.0) * step(nth, left);
		gone = grow <= 0.0;
		vec4 more = dice4(dice.wy * 83.0 + seed.zw * 47.0);
		float pick = dice.y * all;
		int kind = 7;
		vec4 sum = vec4(wild.x, wild.x + wild.y, wild.x + wild.y + wild.z, dot(wild, vec4(1.0)));
		if (pick < sum.w) kind = pick < sum.x ? 0 : pick < sum.y ? 1 : pick < sum.z ? 2 : 3;
		else if (pick < sum.w + others.x) kind = 4;
		else if (pick < sum.w + others.x + others.y)
			kind = more.x < 0.18 ? 5 : more.x < 0.36 ? 8 : more.x < 0.68 ? 9 : 10;
		else if (pick < sum.w + others.x + others.y + others.z) kind = 6;
		vec4 build = BUILD[kind];
		// Most of what geese lose is down, only now and then a feather.
		float size = build.x * (kind == 7 ? 0.25 + 0.75 * dice.z * dice.z : 0.72 + 0.56 * dice.z) * grow;
		// Never smaller than a pixel: a daisy is a white speck as far as one can see it.
		size = max(size, uPixel * d * 1.15 * step(0.01, grow));
		bool lies = kind == 6 || kind == 7;
		float high = lies ? s.tall * (0.35 + 0.5 * more.y) : s.tall * (0.85 + 0.3 * more.y) + build.y * (0.5 + more.z);
		if (g.kind.y > 0.5 && !lies) high = s.tall * (0.8 + 0.6 * more.y);
		float turn = dice.w * 6.2831853, tip = build.w * more.w;
		// Open flowers look towards the light, more or less.
		vec2 to = normalize(vec2(cos(turn), sin(turn)) + uLamp.xz * (lies ? 0.0 : 0.8));
		vec3 up = normalize(vec3(to.x * sin(tip), cos(tip), to.y * sin(tip)));
		vec3 one = normalize(cross(up, vec3(-to.y, 0.02, to.x)) + 1e-4);
		vec3 two = cross(up, one);
		vec2 blown = lies ? vec2(0.0) : windAt(rootAt, dice.w) * high * 0.8;
		// Snow hides what stands lower than it lies deep; a few leaves came down after it.
		float lying = snowDeep(rootAt);
		if (lying > 0.0) high = lies && more.z > 0.6 ? 0.006 : high - lying;
		vec3 middle = vec3(blown.x, high, blown.y);
		// Only autumn's leaves have colours; what lies about in other seasons is old and brown.
		vFlower = vec4(joint.xy, float(kind), kind == 6 && uYear.w < 0.03 ? 0.7 + 0.3 * more.x : more.x);
		if (joint.x < 2.0) {
			float c = cos(turn), sn = sin(turn);
			vec2 at = mat2(c, sn, -sn, c) * joint.xy;
			float r2 = dot(joint.xy, joint.xy);
			bladeAt += middle + (one * at.x + two * at.y + up * build.z * (r2 - 0.5)) * size * 0.5;
			bladeOut = up;
			vSide = -(one * at.x + two * at.y) * build.z * 1.6;
		} else {
			// The stalk: thinner than a blade, and only where one is near enough to see it.
			vec3 look = normalize(bladeAt + uBase - uMeadowEye);
			vec3 side = normalize(vec3(-look.z, 0.0, look.x) + 1e-4);
			float thin = lies || kind == 4 && d > 4.0 ? 0.0 : 0.0016 * grow;
			bladeAt += middle * joint.y + side * (joint.x - 4.0) * thin * 0.5;
			bladeOut = -look;
			vSide = side * (joint.x - 4.0);
		}
		bool ball = kind == 2 || kind == 3;
		vDeep = vec3(joint.x < 2.0 ? (kind == 4 ? 0.7 : lies ? 0.85 : 1.0) : 0.6, joint.x < 2.0 ? (lies ? 0.7 : 1.1) : 0.5,
			ball ? 0.8 : smoothstep(3.0, 9.0, d) * 0.6);
		vSun = sunOn(bladeAt + uBase + uLamp * 0.03, more.yz);
		vGreen = s.leaf;
	}
	if (gone) bladeAt = vec3(0.0, -9.0, 0.0);
`;

const is = (name: Shape) => `kind == ${SHAPE[name]}`;
/** Paints and cuts out what stands there. vFlower: place on the bowl, kind, dice. */
export const FLOWER_COLOUR = /* glsl */ `
	{
		int kind = int(vFlower.z + 0.5);
		vec2 q = vFlower.xy;
		float r = length(q), a = atan(q.y, q.x), dice = vFlower.w;
		float px = max(fwidth(r), 1e-4);
		// Seen from too far for petals, a flower is a round spot of its average colour.
		float plain = smoothstep(0.12, 0.5, px);
		float edge = 0.98, inner = 0.0;
		bladeWax = 0.5;
		if (q.x > 2.0) {
			bladeLeaf = vGreen * vec3(0.9, 0.95, 0.9);
			bladeThrough = bladeLeaf * 0.3;
			edge = 99.0;
		} else if (${is('daisy')} || ${is('oxeye')}) {
			float n = ${is('daisy')} ? 24.0 : 19.0, eye_ = ${is('daisy')} ? 0.36 : 0.32;
			float petal = abs(sin(a * n * 0.5 + dice * 7.0));
			edge = mix(0.8 + 0.2 * sqrt(petal), 0.9, plain);
			inner = smoothstep(eye_ + 0.03, eye_ - 0.03, r);
			bladeLeaf = mix(vec3(0.74, 0.75, 0.74) * mix(0.66 + 0.34 * petal, 0.86, plain), vec3(0.72, 0.4, 0.012), inner);
			bladeLeaf = mix(bladeLeaf, vec3(0.62, 0.36, 0.42), smoothstep(0.75, 1.0, r) * 0.5 * step(0.7, dice) * (1.0 - inner));
			bladeThrough = mix(vec3(0.3, 0.3, 0.26), vec3(0.05, 0.03, 0.0), inner);
		} else if (${is('dandelion')}) {
			float ray = abs(sin(a * 31.0 + floor(r * 5.0) * 1.7));
			edge = mix(0.78 + 0.22 * ray, 0.9, plain);
			bladeLeaf = vec3(0.82, 0.5, 0.008) * mix(0.55 + 0.5 * ray * r + 0.25 * r, 0.9, plain);
			bladeThrough = vec3(0.25, 0.14, 0.0);
		} else if (${is('clock')}) {
			float ray = abs(sin(a * 17.0 + r * 9.0)) * abs(sin(r * 14.0 + 1.0));
			bladeLeaf = vec3(0.42, 0.41, 0.38);
			bladeThrough = vec3(0.4, 0.39, 0.36);
			inner = smoothstep(0.2, 0.12, r);
			bladeLeaf = mix(bladeLeaf, vec3(0.14, 0.1, 0.05), inner);
			diffuseColor.a = clamp(mix(0.25 + 0.6 * ray, 0.45, plain) + smoothstep(0.7, 0.95, r) * 0.35 + inner, 0.0, 1.0);
		} else if (${is('clover')}) {
			float floret = abs(sin(a * 9.0 + floor(r * 4.0) * 2.4));
			bladeLeaf = mix(vec3(0.66, 0.64, 0.58), vec3(0.5, 0.2, 0.32), step(0.72, dice) * smoothstep(0.1, 0.8, r));
			bladeLeaf *= mix(0.55 + 0.5 * floret, 0.8, plain);
			bladeThrough = bladeLeaf * 0.4;
		} else if (${is('leaf')}) {
			// Three leaflets with a pale chevron, folded a little along their middles.
			float third = 2.0943951, b = mod(a + third * 0.5, third) - third * 0.5;
			vec2 t = vec2(cos(b), sin(b)) * r;
			edge = length((t - vec2(0.52, 0.0)) * vec2(1.0, 1.08 - 0.25 * t.x)) / 0.47;
			float mark = smoothstep(0.09, 0.03, abs(t.x - 0.5 + abs(t.y) * 0.8)) * smoothstep(0.4, 0.2, abs(t.y));
			bladeLeaf = uLeaf * vec3(0.6, 0.8, 0.85) * (0.75 + 0.5 * dice) * (1.0 + 0.7 * mark) * (0.9 + 0.2 * smoothstep(0.0, 0.05, abs(t.y)));
			bladeThrough = uThrough * vec3(0.7, 0.85, 1.0);
			r = edge;
			edge = 1.0;
			px = max(fwidth(r), 1e-4);
			bladeWax = 0.8;
		} else if (${is('poppy')}) {
			float fold = abs(sin(a * 2.0));
			edge = 0.86 + 0.12 * fold;
			inner = smoothstep(0.2, 0.14, r);
			bladeLeaf = mix(vec3(0.62, 0.028, 0.012) * (0.75 + 0.35 * fold), vec3(0.012, 0.01, 0.014), inner);
			bladeThrough = vec3(0.4, 0.02, 0.005) * (1.0 - inner);
		} else if (${is('cornflower')}) {
			float ray = abs(sin(a * 4.5 + dice * 5.0));
			edge = mix(0.55 + 0.45 * sqrt(ray), 0.8, plain);
			bladeLeaf = mix(vec3(0.045, 0.085, 0.48), vec3(0.1, 0.03, 0.22), smoothstep(0.45, 0.3, r));
			bladeThrough = vec3(0.02, 0.04, 0.22);
		} else if (${is('buttercup')}) {
			float petal = abs(cos(a * 2.5));
			edge = mix(0.7 + 0.3 * petal, 0.9, plain);
			bladeLeaf = vec3(0.8, 0.56, 0.01) * mix(0.8 + 0.25 * petal, 0.95, plain);
			bladeThrough = vec3(0.35, 0.22, 0.0);
			bladeWax = 1.6;
		} else if (${is('fallen')}) {
			// A pointed oval with a midrib; the older it is, the browner.
			float wide = 0.62 * (1.0 - 0.45 * q.x) * sqrt(max(1.0 - q.x * q.x, 0.0));
			float vein = abs(sin((q.x * 1.4 - abs(q.y)) * 13.0));
			vec3 fresh = mix(vec3(0.52, 0.3, 0.035), vec3(0.42, 0.13, 0.03), fract(dice * 7.0));
			bladeLeaf = mix(fresh, vec3(0.17, 0.085, 0.04), smoothstep(0.25, 0.9, dice)) * mix(0.8 + 0.25 * vein, 0.95, plain);
			bladeLeaf *= 0.75 + 0.35 * smoothstep(0.0, 0.05, abs(q.y));
			bladeThrough = bladeLeaf * vec3(0.8, 0.6, 0.3);
			r = abs(q.y) / max(wide, 1e-3);
			px = max(fwidth(q.y) / max(wide, 0.08), 1e-4);
			bladeLeaf *= 1.0 - 0.35 * uWet;
		} else {
			float bow = q.y - 0.22 * q.x * q.x + 0.1;
			r = abs(bow) / (0.2 * sqrt(max(1.0 - q.x * q.x, 0.0)) + 0.012);
			px = max(fwidth(q.y) * 5.0, 1e-4);
			bladeLeaf = vec3(0.78, 0.78, 0.76) * (0.8 + 0.2 * step(0.02, abs(bow)));
			bladeThrough = vec3(0.3);
		}
		float mask = clamp((edge - r) / px + 0.5, 0.0, 1.0);
		diffuseColor.a = min(diffuseColor.a, mask);
		if (diffuseColor.a < 0.05) discard;
	}
`;
