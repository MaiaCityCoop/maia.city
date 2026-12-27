// What a point of the ground looks like: the stone, tar or lawn itself, then what traffic, dirt,
// rain and snow have done to it. It fills in the numbers the lighting works with.
import { NEAR_EDGE } from '../kinds';
import { SLAB, SLAB_GLSL } from './tools';

const CHANNEL = SLAB.channel.toFixed(2);

export const PAVE = /* glsl */ `
struct Ground { vec3 colour; float rough; float metal; vec2 slope; float wet; float pool; float snow; };

/** Tar: wheels polish two ruts in each lane, oil drips between them, old cuts are patched. */
void tar(inout Ground g, int kind, vec2 at, vec2 uv, vec4 worn, float lane, float px, float high) {
	bool road = IS_DRIVEN;
	float rut = road ? exp(-pow((lane - 0.25) / 0.085, 2.0)) : 0.0;
	float oil = road ? exp(-pow(lane / 0.05, 2.0)) : 0.0;
	vec2 cell = vec2(9.0, 3.1);
	vec2 id = floor(uv / cell + 0.13 * vec2(0.0, 1.0));
	float odd = grain(id + 0.5);
	if (odd < 0.13 && !IS_PAINT) {
		vec2 in_ = fract(uv / cell + 0.13 * vec2(0.0, 1.0)) * cell;
		vec2 size = cell * vec2(0.25 + 0.6 * grain(id + 1.5), 0.35 + 0.5 * grain(id + 2.5));
		vec2 d = min(in_ - 0.15, size - in_);
		float edge = min(d.x, d.y);
		float patch_ = clamp(edge / max(px, 0.01) + 0.5, 0.0, 1.0);
		g.colour *= mix(1.0, odd < 0.08 ? 0.8 : 1.13, patch_);
		g.colour *= 1.0 - 0.5 * joint(edge, 0.04, px);
	}
	g.colour *= 0.86 + 0.28 * worn.b;
	g.colour *= 1.0 - 0.16 * smoothstep(0.5, 0.75, worn.g);
	g.colour *= 1.0 - 0.10 * rut * (0.6 + 0.8 * worn.b) - 0.13 * oil * worn.g * 1.6;
	g.rough -= 0.16 * rut;
	g.slope *= 1.0 - 0.45 * rut;
	// Old cracks are poured out with bitumen: dark, smooth and a hand wide.
	// Only some stretches are that old.
	float seam = worn.r * (road ? 1.0 : 0.6) * smoothstep(0.54, 0.66, swell(at * 0.031 + 4.0));
	g.colour = mix(g.colour, vec3(0.018), seam * 0.8);
	g.rough = mix(g.rough, 0.5, seam);
}

/** A manhole cover: an iron lid in a concrete ring, in the lane or beside it. */
void manhole(inout Ground g, vec2 at, float px) {
	vec2 id = floor(at / 11.0);
	if (grain(id + 0.7) > 0.4 || px > 0.35) return;
	vec2 middle = (id + 0.2 + 0.6 * vec2(grain(id + 1.7), grain(id + 2.7))) * 11.0;
	float kerb = textureLod(uField, (middle - vec2(CITY_X, CITY_Z)) / CITY_SPAN, 0.0).b;
	vec2 to = at - middle;
	float d = length(to);
	if (d > 0.5 || kerb < 0.2) return;
	float lid = clamp((0.31 - d) / px + 0.5, 0.0, 1.0);
	float ring = clamp((0.41 - d) / px + 0.5, 0.0, 1.0);
	vec2 stud = abs(fract(to * 14.0) - 0.5);
	float iron = 0.075 + 0.035 * smoothstep(0.34, 0.26, max(stud.x, stud.y)) * smoothstep(0.03, 0.01, px);
	g.colour = mix(g.colour, vec3(0.19, 0.185, 0.175), ring);
	g.colour = mix(g.colour, vec3(iron, iron * 0.95, iron * 0.88), lid);
	g.rough = mix(g.rough, 0.5, lid);
	g.metal = lid * 0.6;
	g.colour *= 1.0 - 0.6 * joint(d - 0.31, 0.014, px);
	g.slope *= 1.0 - ring;
}

/** Metres to the next wall, in the middle of a strip that runs along the street. */
float wallAt(vec2 at, vec2 way, float off, float ahead) {
	return fieldAt(at + vec2(-way.y, way.x) * off + way * ahead).a * ${NEAR_EDGE.toFixed(1)};
}
/** 1 on the channel of small setts that leads the rain along the houses of a shopping street. */
float channel(vec2 at, vec2 way, float across, float px) {
	if (px > 0.25) return 0.0;
	float strip = 0.55, middle = (floor(across / strip) + 0.5) * strip - across;
	float here = wallAt(at, way, middle, 0.0);
	if (here < ${CHANNEL} - strip * 1.6 || here > ${CHANNEL} + strip * 1.6) return 0.0;
	float left = wallAt(at, way, middle - strip, 0.0), right = wallAt(at, way, middle + strip, 0.0);
	// Only along a straight wall: round a corner it would climb in steps.
	float bend = abs(wallAt(at, way, middle, 1.5) - wallAt(at, way, middle, -1.5));
	bool last = here < ${CHANNEL} && max(left, right) >= ${CHANNEL};
	return last && bend < 0.3 ? 1.0 : 0.0;
}
/** Setts a hand wide, darker than the slabs beside them. */
void small(inout Ground g, vec2 uv, vec2 wide, float px) {
	Slab s = slabs(uv, wide, vec3(0.1, 0.11, 0.1), 0.11, 0.014);
	g.colour *= 0.62 * (1.0 + 0.45 * (s.own - 0.5)) * (1.0 - 0.6 * s.joint);
	g.rough = mix(0.72, 0.95, s.joint);
	g.slope += s.lean * 0.05;
}

void stones(inout Ground g, int kind, vec2 at, vec2 uv, vec2 way, vec2 wide, vec4 worn, float px) {
	Slab s;
	if (IS_SLAB && channel(at, way, uv.y, px) > 0.5) {
		small(g, uv, wide, px);
		return;
	}
	if (IS_SLAB) s = slabs(uv.yx, wide.yx, ${SLAB_GLSL.square}, 0.012);
	else if (IS_STONE) s = slabs(uv, wide, vec3(40.0), 1.05, 0.008);
	else s = slabs(uv, wide, ${SLAB_GLSL.pavement}, 0.008);
	float strong = mix(IS_SLAB ? 0.3 : 0.16, 0.1, smoothstep(0.01, 0.1, px));
	g.colour *= 1.0 + strong * (s.own - 0.5);
	// Every few metres one course of darker stone crosses the street.
	if (IS_SLAB) g.colour *= mix(1.0 - 0.38 * step(mod(s.row, ${(SLAB.band * 3).toFixed(1)}), 0.5), 0.97, smoothstep(0.25, 0.8, px));
	// Some slabs came from another quarry, some were changed last year.
	g.colour *= mix(vec3(1.0), vec3(1.05, 1.0, 0.93), step(0.72, fract(s.own * 7.7)) * 0.5);
	g.colour *= 1.0 - (IS_SLAB ? 0.74 : 0.62) * s.joint;
	g.rough = mix(g.rough + 0.1 * (fract(s.own * 3.3) - 0.5), 0.95, s.joint);
	g.slope += s.lean * 0.018;
	// Chewing gum and drops: every pavement has them, most where people walk.
	if (px < 0.03 && !IS_STONE) {
		vec2 id = floor(uv * 4.0);
		vec2 to = fract(uv * 4.0) - 0.2 - 0.6 * vec2(grain(id + 9.1), grain(id + 4.2));
		float spot = smoothstep(0.075, 0.05, length(to)) * step(0.92, grain(id + 2.2));
		g.colour *= 1.0 - 0.2 * spot;
	}
	g.colour *= 0.88 + 0.24 * worn.b;
	g.colour *= 1.0 - 0.14 * smoothstep(0.52, 0.8, worn.g);
	if (IS_RIBBED) {
		float rib = sin(uv.x * 6.2832 / 0.05);
		float calm = smoothstep(0.03, 0.008, wide.x);
		g.colour *= 1.0 + 0.14 * rib * calm;
		g.slope.x += cos(uv.x * 6.2832 / 0.05) * 0.5 * calm;
	}
}

/** Lawn: never one green. Dry spots, clover, and the darker stripe by the last tree. */
void lawn(inout Ground g, vec2 at, vec4 worn, float px, float high) {
	float broad = swell(at * 0.045) * 0.6 + swell(at * 0.21) * 0.4;
	g.colour *= mix(vec3(0.82, 0.9, 0.75), vec3(1.22, 1.1, 1.05), broad);
	g.colour = mix(g.colour, g.colour * vec3(1.35, 1.08, 0.72), smoothstep(0.58, 0.8, worn.g) * 0.6);
	g.colour *= mix(1.0, 0.6 + 0.8 * high, smoothstep(0.05, 0.008, px));
}

/** Rain gathers in hollows, in the ruts and along the kerb; the rest is a dark film. */
void rain(inout Ground g, int kind, vec2 at, vec4 worn, float lane, float kerb, float high) {
	float thirst = IS_TAR ? 0.5 : IS_SLAB || IS_PLATE || IS_SETT || IS_STONE ? 0.48 : 0.35;
	if (IS_STEEL) thirst = 0.0;
	// The same hollows as in render/mirror.ts, so the city is mirrored where the water stands.
	float low = 0.93 - cityNoise(at * 0.35) * 0.65 - cityNoise(at * 1.9) * 0.35;
	if (IS_DRIVEN) low -= 0.07 * exp(-pow((lane - 0.25) / 0.09, 2.0)) + 0.1 * smoothstep(0.2, 0.0, kerb);
	low += (high - 0.5) * (IS_SETT || IS_LOOSE ? 0.14 : 0.05);
	float pool = smoothstep(0.5, 0.36, low) * smoothstep(0.35, 0.95, g.wet);
	if (IS_GREEN || IS_PAINT && worn.g < 0.5) pool *= 0.2;
	g.colour *= 1.0 - thirst * g.wet;
	g.colour = mix(g.colour, g.colour * 0.72, pool);
	g.rough = mix(g.rough, g.rough * 0.42 + 0.05, g.wet * (IS_GREEN || IS_LOOSE ? 0.3 : 1.0));
	g.rough = mix(g.rough, 0.035, pool);
	g.slope *= 1.0 - 0.96 * pool;
	g.pool = pool;
}

/** Snow stays white on lawns, is trodden grey where people walk and ground to slush by wheels. */
void snow(inout Ground g, int kind, vec2 at, float lane, float kerb, float wall, float high, float px) {
	if (uSnow <= 0.0 || IS_STEEL) return;
	// How it lies is one rule for the whole city: engine/snow.ts, brought along by surface.ts.
	float fall = snowLies(at, px, uSnow);
	float steps = swell(at * 2.3) * 0.55 + swell(at * 7.0) * 0.45;
	vec3 white = vec3(0.84, 0.87, 0.92);
	vec3 slush = vec3(0.36, 0.35, 0.34);
	float cover = fall;
	vec3 tone = white;
	if (IS_DRIVEN) {
		float rut = exp(-pow((lane - 0.25) / 0.12, 2.0));
		float heap = smoothstep(0.24, 0.05, kerb);
		cover *= clamp(0.62 + 0.5 * heap - 1.1 * rut + 0.5 * (steps - 0.5), 0.0, 1.0);
		tone = mix(slush, white * 0.86, clamp(heap * 0.8 + 0.25 * steps, 0.0, 1.0));
	} else if (IS_GREEN || IS_LOOSE) {
		cover *= mix(1.0, smoothstep(0.75, 0.35, high), smoothstep(0.9, 0.3, uSnow));
	} else {
		float shelter = max(smoothstep(0.3, 0.05, wall), smoothstep(0.16, 0.03, kerb));
		// Soles press it down step by step: small prints with crisp edges, not soft clouds.
		float prints = steps * 0.62 + swell(at * 17.0) * 0.24 + (1.0 - high) * 0.14;
		float trod = (1.0 - shelter) * mix(smoothstep(0.44, 0.56, prints), 0.68, smoothstep(0.03, 0.45, px));
		cover *= 1.0 - 0.62 * trod;
		tone = mix(white, slush * 1.5, trod * 0.75);
	}
	g.colour = mix(g.colour * (1.0 - 0.35 * fall), tone * (0.92 + 0.12 * steps), cover);
	g.rough = mix(mix(g.rough, 0.3, fall * 0.7), 0.92, cover);
	g.slope = mix(g.slope, (vec2(steps, swell(at.yx * 5.0)) - 0.5) * 0.35, cover);
	g.metal *= 1.0 - cover;
	g.snow = cover;
}
`;
