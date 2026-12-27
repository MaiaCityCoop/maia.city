// The floor of a yard, point by point: the paving in its middle, another one along the walls, moss
// in the joints where no sun comes, a drain with its puddle, lids, stains, and leaves in autumn.

export const PAVE = /* glsl */ `
struct YardFloor { vec3 colour; float rough; float metal; vec2 lean; };

/** Average colours in linear light, by what is laid. */
vec3 yardMean(int layer) {
	if (layer == 100) return vec3(0.055, 0.04, 0.027);
	if (layer == 101) return vec3(0.27, 0.255, 0.23);
	return uMean[layer].rgb;
}
/** Concrete stones, ten by twenty, laid like a wall. */
vec4 yardPavers(vec2 at, float px) {
	vec2 p = at / vec2(0.2, 0.1);
	p.x += 0.5 * mod(floor(p.y), 2.0);
	vec2 id = floor(p), in_ = fract(p);
	vec2 d = min(in_, 1.0 - in_) * vec2(0.2, 0.1);
	float joint = 1.0 - smoothstep(0.002, 0.006 + px, min(d.x, d.y));
	return vec4(cityHash(id), joint * smoothstep(0.05, 0.008, px), (in_ - 0.5));
}

/** A lid of cast iron in its frame: x inside the frame, y on the iron, z the pattern. */
vec3 yardLid(vec2 to, vec2 size, float px) {
	vec2 d = size - abs(to);
	float frame = clamp(min(d.x, d.y) / max(px, 0.002) + 0.5, 0.0, 1.0);
	float iron = clamp((min(d.x, d.y) - 0.035) / max(px, 0.002) + 0.5, 0.0, 1.0);
	vec2 stud = abs(fract(to * 13.0) - 0.5);
	return vec3(frame, iron, smoothstep(0.32, 0.24, max(stud.x, stud.y)) * smoothstep(0.03, 0.008, px));
}

/** Leaves that the wind has brought to the walls, each a small shape of its own. */
vec4 yardLitter(vec2 at, float wall, float px) {
	vec4 found = vec4(0.0);
	for (int k = 0; k < 3; k++) {
		vec2 p = at * (9.0 + float(k) * 2.3) + float(k) * 7.7, id = floor(p);
		float own = cityHash(id + float(k) * 13.0);
		float heap = smoothstep(1.7, 0.1, wall) * 0.75 + 0.14 * uFallen;
		heap *= 0.35 + 1.1 * cityNoise(at * 0.8 + 3.0);
		if (own > heap * uFallen) continue;
		vec2 to = fract(p) - 0.5;
		float a = own * 40.0 + cityHash(id + 2.0) * 6.28;
		to = mat2(cos(a), -sin(a), sin(a), cos(a)) * to;
		float r = length(to * vec2(1.5, 1.0)), lobes = 0.38 + 0.05 * cos(atan(to.x, to.y) * 3.0 + own * 9.0);
		float on = smoothstep(lobes, lobes - 0.06 - px * 9.0, r);
		float hue = cityHash(id + 5.0);
		vec3 tone = mix(vec3(0.30, 0.13, 0.03), hue > 0.5 ? vec3(0.42, 0.27, 0.05) : vec3(0.15, 0.065, 0.03), abs(hue - 0.5) * 2.0);
		found = mix(found, vec4(tone * (0.7 + 0.5 * smoothstep(0.05, 0.0, abs(to.x))), 1.0), on);
	}
	return found;
}

YardFloor yardFloor(vec2 at, vec4 pave, vec4 own) {
	float px = max(length(fwidth(at)) * 0.7, 0.0005);
	float wall = pave.w, seed = own.z;
	float ragged = (cityNoise(at * 1.4 + seed * 9.0) - 0.5);
	bool edge = wall < pave.z;
	int layer = int(floor((edge ? pave.y : pave.x) + 0.5));
	YardFloor f;
	f.colour = yardMean(layer);
	f.rough = 0.9;
	f.metal = 0.0;
	f.lean = vec2(0.0);
	float joint = 0.0;
	if (layer == 101) {
		vec4 s = yardPavers(at, px);
		f.colour *= (0.8 + 0.4 * s.x) * mix(1.0, 0.35, s.y);
		joint = s.y;
	} else if (layer < 100) {
		CityPhoto photo = cityPhoto(layer, at / photoMetres[layer], yardJump[layer]);
		float f_mean = uMean[layer].g;
		f.colour *= photo.tone;
		f.rough = uMean[layer].a * photo.rough;
		f.lean = photo.lean * 1.3;
		joint = smoothstep(0.72, 0.42, photoLight(photo.tone));
		// Asphalt has greyed in thirty summers, and moss finds no joints in it.
		float tar = smoothstep(0.17, 0.12, f_mean);
		f.colour *= 1.0 + 0.75 * tar;
		joint *= 1.0 - 0.8 * tar;
	} else f.colour *= 0.6 + 0.9 * cityNoise(at * 21.0) * cityNoise(at * 5.0 + 3.0) * 2.0;
	// Where one paving meets the other lies a narrow kerb, sunk to the floor.
	float seam = abs(wall - pave.z);
	if (pave.z > 0.2 && seam < 0.05) {
		f.colour = vec3(0.24, 0.23, 0.21) * (0.85 + 0.3 * cityNoise(at * 40.0));
		f.colour *= mix(0.4, 1.0, smoothstep(0.05, 0.038, seam + px * 0.5));
		joint = 0.0;
	}
	// Old repairs, oil below the parked, and the pale paths of many soles.
	float broad = cityNoise(at * 0.33 + seed * 31.0), fine = cityNoise(at * 2.7);
	f.colour *= 0.74 + 0.42 * broad + 0.16 * (fine - 0.5);
	f.colour *= 1.0 - 0.14 * smoothstep(0.55, 0.9, cityNoise(at * 1.3 + seed * 5.0) * 0.7 + 0.3 * fine);
	// Damp and dirt keep to the foot of the walls.
	f.colour *= mix(0.55, 1.0, smoothstep(0.0, 0.55, wall + ragged * 0.35));
	// Moss: in the joints first, then as a skin over the stones of the darkest corners.
	float shade = own.w * (0.45 + 0.75 * smoothstep(3.0, 0.2, wall)) + ragged * 0.55;
	float moss = clamp(joint * smoothstep(0.1, 0.55, shade) + 0.75 * smoothstep(0.62, 1.0, shade + 0.3 * (fine - 0.5)), 0.0, 1.0);
	if (layer == 100) moss *= 0.5;
	f.colour = mix(f.colour, mix(vec3(0.045, 0.06, 0.018), vec3(0.10, 0.125, 0.03), cityNoise(at * 60.0)), moss * 0.85);
	f.rough = mix(f.rough, 1.0, moss);
	// The drain in its dip, with the last rain still round it.
	vec2 drain = at - own.xy;
	float far = length(drain) + ragged * 0.5;
	f.colour *= 1.0 - 0.35 * smoothstep(1.7, 0.2, far);
	float pool = smoothstep(0.95, 0.75, far) * smoothstep(0.02, 0.3, uWet + 0.16 * step(0.45, seed));
	f.colour *= 1.0 - 0.5 * pool;
	f.rough = mix(f.rough, 0.04, pool);
	f.lean *= 1.0 - 0.95 * pool;
	vec3 grate = yardLid(drain, vec2(0.17), px);
	float slot = smoothstep(0.2, 0.3, abs(fract(drain.x * 22.0) - 0.5)) * smoothstep(0.03, 0.01, px);
	vec3 lid = yardLid(at - own.xy - vec2(1.9, 0.6 + seed), vec2(0.34, 0.34), px);
	float iron = max(grate.y, lid.y), frame = max(grate.x, lid.x);
	f.colour = mix(f.colour, vec3(0.12, 0.115, 0.105), frame);
	f.colour = mix(f.colour, vec3(0.06, 0.052, 0.045) * (1.0 + 0.6 * lid.z) * (1.0 - 0.9 * slot * grate.y), iron);
	f.rough = mix(f.rough, 0.55, iron);
	f.metal = 0.6 * iron;
	f.lean *= 1.0 - frame;
	vec4 litter = yardLitter(at, wall, px);
	f.colour = mix(f.colour, litter.rgb, litter.a);
	f.rough = mix(f.rough, 0.85, litter.a);
	return f;
}

/** Soles in the snow, three crossing lots of them: how deep, and which way their rims lean. */
vec3 yardSoles(vec2 at, float much, float px) {
	vec3 found = vec3(0.0);
	for (int k = 0; k < 3; k++) {
		vec2 p = at * 2.7 + float(k) * 5.37, id = floor(p);
		if (cityHash(id + float(k) * 19.0) > much) continue;
		vec2 to = (fract(p) - 0.5 - 0.3 * (vec2(cityHash(id + 1.0), cityHash(id + 2.0)) - 0.5)) / 2.7;
		float a = cityHash(id + 4.0 + float(k)) * 6.28;
		mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a));
		vec2 q = turn * to;
		// Broad at the ball of the foot, narrow before the heel.
		float wide = 0.05 - 0.014 * smoothstep(0.045, 0.0, abs(q.y + 0.035));
		vec2 d = abs(q) / vec2(wide, 0.142);
		float r = pow(d.x * d.x * d.x + d.y * d.y * d.y, 0.3333), soft = 0.16 + px * 14.0;
		float in_ = smoothstep(1.0 + soft, 1.0 - soft, r);
		float rim = smoothstep(0.55, 1.0, r) * smoothstep(1.5, 1.0, r);
		found = vec3(max(found.x, in_), found.yz + normalize(to + 1e-5) * rim);
	}
	return found;
}
/** Snow is trodden where one walks from the gateway to the doors: packed grey, full of soles, down
 * to the stones in places. Elsewhere it lies white, in soft waves, with a few steps across it. */
void yardTrod(inout YardFloor f, inout vec3 colour, inout float rough, vec2 at, float lying, float trodden) {
	if (lying < 0.02) return;
	float px = max(length(fwidth(at)) * 0.7, 0.0005);
	float broad = cityNoise(at * 1.3 + 4.0), fine = cityNoise(at * 8.0) * 0.6 + cityNoise(at * 23.0) * 0.4;
	float much = smoothstep(0.12, 0.8, trodden + 0.55 * (broad - 0.5) * step(0.01, trodden));
	vec3 sole = yardSoles(at, 0.05 + 0.6 * much, px) * smoothstep(0.05, 0.012, px);
	vec3 packed_ = vec3(0.6, 0.605, 0.625) * (0.8 + 0.4 * fine);
	vec3 snow = mix(colour, packed_, much * (0.55 + 0.45 * fine));
	snow *= 1.0 - 0.09 * sole.x;
	// Slush, and at the most trodden spots the wet paving itself.
	float bare = smoothstep(0.84, 1.15, much * (0.4 + 0.5 * broad + 0.45 * fine) + 0.06 * sole.x * much);
	snow = mix(snow, mix(vec3(0.3, 0.29, 0.28), f.colour * 0.7, bare), 0.75 * bare);
	colour = mix(colour, snow, lying);
	rough = mix(rough, mix(0.8, 0.45, bare), lying * much);
	vec2 wave = vec2(cityNoise(at * 1.7 + 0.2) - cityNoise(at * 1.7 - vec2(0.2, 0.0)), cityNoise(at * 1.7 + 9.0) - cityNoise(at * 1.7 + vec2(9.0, 9.3)));
	vec2 lumps = vec2(cityNoise(at * 13.0) - 0.5, cityNoise(at * 13.0 + 31.0) - 0.5) * smoothstep(0.03, 0.008, px);
	f.lean = mix(f.lean, 0.25 * wave + (0.12 + 0.4 * much) * lumps + 0.42 * sole.yz, lying);
	f.metal *= 1.0 - lying;
}
`;
