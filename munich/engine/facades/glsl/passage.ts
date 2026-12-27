// The gateways into the yards from inside: cobbles with two smooth tracks, walls painted or tiled up
// to a man's chest, a vault or a flat ceiling, and what hangs and leans there. The daylight falls in
// at both mouths and a lamp burns at night; both are worked out here, for no light stands in there.
export const PASSAGE = /* glsl */ `
/** How much of a roof is over this: neither rain nor snow come here. */
float fCover = 0.0;
/** How much of the light here has come in through the mouths of a way, and from nowhere else. */
float fInside = 0.0;
/** One metre into the way, from the street. */
vec3 passWay() {
	vec2 d = vPane.xy / 1.5 - 1.0;
	return vec3(d.x, 0.0, d.y) / max(length(d), 0.01);
}

/** The light at p: metres in from the street, right of the middle, over the floor. */
void sheltered(vec3 p, float seed) {
	float len = vRows.y * 0.1, high = vRows.z, wide = vRows.w;
	vec3 way = passWay(), right = vec3(-way.z, 0.0, way.x);
	vec3 n = vec3(dot(vUpward, way), dot(vUpward, right), vUpward.y);
	vec2 far = max(vec2(p.x, len - p.x), 0.0);
	float mouth = wide * high;
	// Whatever faces a mouth sees more of the sky in it.
	vec2 open = mouth / (mouth + 1.15 * far * far) * (0.62 + vec2(-0.4, 0.4) * n.x);
	float nearest = min(far.x, far.y);
	// Whitewash throws on what reaches it, so the middle is dim and never black.
	fSky *= clamp((open.x + open.y) * 1.35, 0.0, 1.0) * 0.86 + 0.17;
	// The sun shines in as far as the opening lets it.
	vec3 sun = vec3(dot(uSun, way), dot(uSun, right), uSun.y);
	float run = (sun.x < 0.0 ? p.x : len - p.x) / max(abs(sun.x), 1e-3);
	vec2 at = vec2(p.y, p.z) + sun.yz * run;
	float soft = 0.015 + 0.02 * run;
	float top = high - (vKind.w > 1.5 ? 0.24 * wide * (1.0 - sqrt(max(1.0 - pow(at.x * 2.0 / wide, 2.0), 0.0))) : 0.0);
	fSun *= smoothstep(-soft, soft, wide * 0.5 - 0.05 - abs(at.x)) * smoothstep(-soft, soft, top - 0.05 - at.y);
	fInside = smoothstep(-0.2, 0.8, nearest);
	fCover = smoothstep(0.1, 1.3 + 0.8 * cityNoise(vCity.xz * 1.7), nearest);
	// One lamp in the middle, two in a long passage; an old bulb is warmer than a tube.
	float many = len > 11.0 ? 2.0 : 1.0;
	float lamp = len * (many < 1.5 ? 0.5 : p.x < len * 0.5 ? 0.28 : 0.72);
	vec3 to = vec3(lamp - p.x, -p.y, high - 0.42 - p.z);
	float r2 = dot(to, to);
	float lit = max(dot(to, n) / sqrt(r2 + 0.01), 0.0) / (r2 + 1.9) + 0.05 / (1.0 + 0.05 * r2);
	vec3 warm = fract(seed * 0.379) < 0.7 ? vec3(1.0, 0.76, 0.5) : vec3(0.88, 0.96, 1.0);
	// By day it burns as well where the way is long, and only its glass shows it.
	fGlow += fTone * warm * lit * 2.7 * max(smoothstep(0.15, 0.7, uNight), len > 9.0 ? 0.012 : 0.0);
}

/** Bends the floor's surface by a slope along the way and across it. */
void leanFloor(vec2 slope) {
	vec3 way = passWay();
	vec3 to = way * slope.x + vec3(-way.z, 0.0, way.x) * slope.y;
	fLean += vec2(to.x, -to.z);
}

/** Granite: q metres along and across. Stones of about size each, worn round. */
void cobbles(vec2 q, vec2 size, float wear) {
	float row = floor(q.x / size.x);
	vec2 cell = vec2(row, floor(q.y / size.y + 0.5 * mod(row, 2.0) + 0.17 * sin(row * 5.1)));
	vec2 in_ = vec2(q.x / size.x - row, fract(q.y / size.y + 0.5 * mod(row, 2.0) + 0.17 * sin(row * 5.1))) - 0.5;
	vec3 d = dice(cell.x, cell.y, 41.0);
	float px = max(fPx.x, fPx.y) / min(size.x, size.y);
	float fine = 1.0 - smoothstep(0.12, 0.5, px);
	in_ += (d.yz - 0.5) * 0.08;
	vec2 e = abs(in_) + (d.zx - 0.5) * 0.05;
	float edge = max(e.x, e.y);
	float joint = smoothstep(0.4 - px, 0.47 + px, edge);
	vec4 g = texture2D(uGrain, q * 1.9 + d.xy);
	vec3 stone = mix(vec3(0.2, 0.196, 0.188), vec3(0.29, 0.275, 0.25), d.x) * (0.82 + 0.36 * g.r);
	stone *= mix(1.0, 0.86 + 0.3 * d.z, fine);
	fTone = mix(stone, vec3(0.1, 0.092, 0.08), joint * 0.8);
	leanFloor(in_ * smoothstep(0.2, 0.5, abs(in_)) * 1.5 * wear * fine);
	fSky *= 1.0 - 0.3 * joint * fine;
	fRough = mix(0.62, 0.92, max(joint, g.a * 0.6));
}

void passFloor(float seed) {
	vec2 q = vec2(vAt.x, vAt.y - 10.0);
	float wide = vRows.w, side = abs(q.y);
	vec3 d = dice(seed, 7.0, 3.0);
	vec4 far = texture2D(uGrain, q * 0.13 + d.xy);
	if (vKind.z > 1.5) {
		// A drive to the garages: asphalt with a gutter.
		vec4 g = texture2D(uGrain, q * 2.3);
		fTone = vec3(0.115, 0.115, 0.118) * (0.8 + 0.3 * g.r + 0.2 * far.g);
		fRough = 0.9;
	} else if (vKind.z > 0.5) {
		// Slabs of cast stone, as in a house put up again after the war.
		vec2 s = q / vec2(0.5, 0.5);
		vec3 e = dice(floor(s.x), floor(s.y), 43.0);
		fTone = vec3(0.3, 0.29, 0.265) * (0.86 + 0.2 * e.x + 0.12 * texture2D(uGrain, q * 1.7).r);
		fTone *= 1.0 - 0.45 * max(bars(q.x, 0.5, 0.006, fPx.x), bars(q.y, 0.5, 0.006, fPx.y));
		fRough = 0.6 + 0.25 * e.y;
	} else {
		float track = band(abs(side - 0.72), -1.0, 0.2, max(fPx.x, fPx.y));
		cobbles(q, vec2(0.15, 0.17), 1.0);
		if (track > 0.0) {
			// Two rows of smooth slabs for the wheels of the carts, darker where rubber runs.
			float slab = floor(q.x / 1.15 + (q.y > 0.0 ? 0.4 : 0.0));
			vec3 e = dice(slab, q.y > 0.0 ? 1.0 : 2.0, 47.0);
			vec3 stone = vec3(0.25, 0.24, 0.22) * (0.86 + 0.22 * e.x + 0.18 * texture2D(uGrain, q * 1.3 + e.xy).r);
			stone *= 1.0 - 0.16 * smoothstep(0.2, 0.0, abs(side - 0.72));
			stone *= 1.0 - 0.6 * bars(q.x + (q.y > 0.0 ? 0.46 : 0.0), 1.15, 0.008, fPx.x);
			fTone = mix(fTone, stone, track);
			fLean *= 1.0 - track;
			fRough = mix(fRough, 0.5, track);
		}
	}
	// Dust gathers along the walls, oil and old gum in the middle.
	float edge = smoothstep(0.38, 0.0, wide * 0.5 - side);
	fTone = mix(fTone, vec3(0.12, 0.108, 0.09), edge * (0.2 + 0.4 * far.a));
	fTone *= 1.0 - 0.3 * smoothstep(0.55, 0.8, far.g) * (1.0 - edge);
	fSky *= 1.0 - 0.22 * smoothstep(0.3, 0.0, wide * 0.5 - side);
	sheltered(vec3(q, 0.0), seed);
}

/** Tiles of 1900 up to the chest, or oil paint; whitewash above. s is -1 or 1. */
void passSide(float seed) {
	float t = vAt.x, v = vAt.y, wide = vRows.w;
	vec3 way = passWay();
	float s = dot(vUpward, vec3(-way.z, 0.0, way.x)) > 0.0 ? -1.0 : 1.0;
	vec3 d = dice(seed, 9.0, 3.0), e = dice(seed, 10.0, 4.0);
	float belt = 1.28 + 0.24 * d.y;
	vec4 near = texture2D(uGrain, vec2(t, v) * 0.61 + d.xy);
	vec4 far = texture2D(uGrain, vec2(t, v) * 0.11 + d.yz + s * 0.3);
	vec4 run = texture2D(uGrain, vec2(t * 0.21, v * 0.05) + d.zx);
	vec3 wash = fTone;
	fTone = wash * (0.86 + 0.16 * far.g + 0.1 * near.a);
	fTone *= 1.0 - vec3(0.055, 0.065, 0.08) * smoothstep(0.52, 0.85, run.b);
	// Plaster that came off and was mended, or not yet.
	float bare_ = smoothstep(0.7, 0.74, far.g * 0.6 + near.a * 0.25 + 0.2 * smoothstep(1.9, belt, v));
	fTone = mix(fTone, vec3(0.3, 0.25, 0.19) * (0.8 + 0.4 * near.r), bare_ * 0.5);
	fLean = (near.ga - 0.5) * 0.06;
	fRough = 0.92;
	bool tiled = vKind.z > 0.5;
	float low = band(v, -9.0, belt, fPx.y);
	if (tiled) {
		vec2 size = vec2(0.152, 0.152);
		vec2 cell = floor(vec2(t, v) / size);
		vec3 h = dice(cell.x, cell.y, 51.0);
		vec3 glaze = d.z < 0.3 ? vec3(0.5, 0.47, 0.39) : d.z < 0.55 ? vec3(0.14, 0.26, 0.2) : d.z < 0.8 ? vec3(0.42, 0.4, 0.36) : vec3(0.26, 0.12, 0.07);
		// A band of darker tiles under the last row.
		if (cell.y > belt / size.y - 2.6 && cell.y < belt / size.y - 1.6) glaze *= vec3(0.36, 0.42, 0.4);
		float mortar = max(bars(t, size.x, 0.0022, fPx.x), bars(v, size.y, 0.0022, fPx.y));
		vec3 tone = mix(glaze * (0.86 + 0.24 * h.x), vec3(0.2, 0.19, 0.17), mortar);
		fTone = mix(fTone, tone, low);
		fRough = mix(fRough, mix(0.16, 0.8, mortar), low);
		fLean = mix(fLean, (h.yz - 0.5) * 0.035, low);
	} else {
		vec3 oil = d.z < 0.24 ? vec3(0.33, 0.26, 0.13) : d.z < 0.42 ? vec3(0.18, 0.25, 0.19) : d.z < 0.62 ? vec3(0.27, 0.28, 0.27)
			: d.z < 0.76 ? vec3(0.23, 0.09, 0.06) : d.z < 0.9 ? vec3(0.4, 0.36, 0.27) : vec3(0.17, 0.2, 0.24);
		oil *= 0.9 + 0.2 * far.g;
		fTone = mix(fTone, oil, low);
		fRough = mix(fRough, 0.42 + 0.2 * near.a, low);
		fTone = mix(fTone, oil * 0.45, band(v, belt - 0.012, belt + 0.012, fPx.y));
	}
	// Handlebars, bins and carts rub along at their own heights and leave the plaster bare.
	vec4 rub = texture2D(uGrain, vec2(t * 0.021 + e.x, v * 1.1 + e.y));
	vec4 bit = texture2D(uGrain, vec2(t * 0.17, v * 3.7) + e.yz);
	float at = exp(-pow((v - 0.98) / 0.1, 2.0)) + 0.8 * exp(-pow((v - 0.55) / 0.13, 2.0));
	float worn = smoothstep(0.62, 0.8, rub.g * 0.7 + bit.r * 0.3 + at * 0.2) * smoothstep(0.1, 0.5, at);
	fTone = mix(fTone, tiled ? fTone * 0.6 : vec3(0.4, 0.37, 0.32), worn * 0.32);
	float black = smoothstep(0.6, 0.72, bit.a * 0.5 + rub.a * 0.5 + at * 0.09) * smoothstep(0.25, 0.7, at);
	fTone = mix(fTone, vec3(0.05), black * 0.3);
	// Salt and damp climb up from the floor, and the last hand's breadth is black with dirt.
	float damp = 1.0 - smoothstep(0.03, 0.12 + 0.55 * far.a * near.a, v);
	fTone *= mix(vec3(1.0), vec3(0.55, 0.52, 0.48), damp);
	fSky *= 0.8 + 0.2 * smoothstep(0.0, 0.5, v);
	fSky *= 0.75 + 0.25 * smoothstep(0.0, 0.55, vRows.z - v);
	sheltered(vec3(t, s * wide * 0.5, v), seed);
}

/** Whitewash black with the smoke of a hundred winters, or shallow caps between beams. */
void passOver(float seed) {
	vec2 q = vec2(vAt.x, vAt.y - 10.0);
	float high = vRows.z, wide = vRows.w;
	vec4 near = texture2D(uGrain, q * 0.57);
	vec4 far = texture2D(uGrain, q * vec2(0.07, 0.17) + seed * 0.013);
	fTone *= 0.8 + 0.2 * far.g + 0.1 * near.a;
	fTone *= 1.0 - 0.3 * smoothstep(0.5, 0.85, far.a) - 0.25 * smoothstep(0.62, 0.9, far.b);
	fLean = (near.ga - 0.5) * 0.08;
	if (vKind.z > 0.5) {
		float x = fract(q.x / 1.3) - 0.5;
		fSky *= 1.0 - 0.35 * smoothstep(0.36, 0.5, abs(x));
		fTone *= 1.0 - 0.18 * bars(q.x, 0.13, 0.004, fPx.x);
	}
	fSky *= 0.72;
	float up = vKind.w > 1.5 ? 0.24 * wide * (1.0 - sqrt(max(1.0 - pow(q.y * 2.0 / wide, 2.0), 0.0))) : 0.0;
	sheltered(vec3(q, high - up), seed);
}

/** Dressed granite or painted plaster round a mouth: vAt runs along the arch and across it. */
void passStone(float seed) {
	vec4 g = texture2D(uGrain, vAt * 1.7 + seed * 0.017), far = texture2D(uGrain, vAt * 0.19 + seed * 0.013);
	fTone *= 0.84 + 0.2 * g.r + 0.14 * far.g;
	if (vKind.z > 0.5) {
		float every = 0.42;
		fTone *= 1.0 - 0.45 * bars(vAt.x, every, 0.006, fPx.x);
		fTone *= 0.93 + 0.14 * dice(floor(vAt.x / every + 0.5), seed, 7.0).x;
	}
	fLean = (g.ga - 0.5) * 0.12;
	fRough = 0.8;
}

/** Oak boards that a hundred years of oil and rain have darkened, most at the foot. */
void passWood(float seed) {
	vec2 q = vAt;
	float board = floor(q.x / 0.135);
	vec3 d = dice(board, seed, 61.0);
	vec4 grain_ = texture2D(uGrain, vec2(q.x * 3.7 + d.x, q.y * 0.21 + d.y));
	vec4 far = texture2D(uGrain, q * 0.4 + d.zx);
	fTone *= 0.72 + 0.3 * grain_.r + 0.2 * d.z + 0.16 * far.a;
	fTone *= 1.0 - 0.5 * bars(q.x, 0.135, 0.004, fPx.x) * step(0.5, vKind.z);
	fTone = mix(fTone, vec3(0.13, 0.12, 0.105), 0.45 * (1.0 - smoothstep(0.02, 0.5, q.y)));
	fLean = vec2(grain_.r - 0.5, 0.0) * 0.14;
	fRough = 0.55 + 0.2 * far.a;
}

/** Things to read: papers behind glass, trades on enamel, the number, bells, letter boxes. */
void passPlate(float seed) {
	vec2 p = (vAt - vSize.xy * 0.5) * vec2(-1.0, 1.0), h = vSize.xy * 0.5;
	float what = vKind.z, which = floor(vSize.z * 10.0 + 0.5);
	fRough = 0.35;
	if (what < 0.5) {
		// A board of cork with what the owner, the choir and the plumber have to say.
		fTone = vec3(0.3, 0.2, 0.11) * (0.8 + 0.4 * texture2D(uGrain, vAt * 3.0).r);
		vec2 cell = floor((vAt - 0.06) / vec2(0.27, 0.34));
		vec3 d = dice(cell.x, cell.y, seed);
		vec2 q = (fract((vAt - 0.06) / vec2(0.27, 0.34)) - 0.5) * vec2(0.27, 0.34) + (d.yz - 0.5) * 0.03;
		float c = cos((d.y - 0.5) * 0.14), s = sin((d.y - 0.5) * 0.14);
		q = mat2(c, s, -s, c) * q;
		vec4 sheet = paper(q * vec2(-1.0, 1.0), floor(d.x * 11.99), 0.29);
		if (d.z < 0.86) fTone = mix(fTone, sheet.rgb, sheet.a);
		fTone = mix(vec3(0.12), fTone, box(p, h - 0.025));
		fRough = 0.2;
	} else if (what < 1.5) {
		// A trade in the yard, on enamel or painted wood.
		float edge = 1.0 - box(p, h - 0.018);
		bool light = dot(fTone, vec3(0.33)) > 0.25;
		vec3 ink = light ? vec3(0.03, 0.03, 0.05) : vec3(0.82, 0.8, 0.72);
		float high = min(h.y * 1.35, h.x * 1.84 / max(nameWide(which) * 8.0, 0.5));
		fTone = mix(fTone, ink, max(letters(p, which, high), edge * 0.6));
	} else if (what < 2.5) {
		// The number, white on blue.
		vec4 plate = paper(p + vec2(0.15 - 0.3 * mod(which, 2.0), 0.15 - 0.3 * mod(floor(which / 2.0), 2.0)), 12.0 + floor(which / 4.0), 0.6);
		fTone = mix(fTone, plate.rgb, plate.a);
		fRough = 0.22;
	} else if (what < 3.5) {
		// Letter boxes: a flap, a name in its frame, a lock on each.
		vec2 size = vec2(0.3, 0.16);
		vec2 q = fract(vAt / size) * size - size * 0.5;
		vec3 d = dice(floor(vAt.x / size.x), floor(vAt.y / size.y), seed);
		fTone *= 1.0 - 0.7 * (1.0 - box(q, size * 0.5 - 0.004));
		fTone = mix(fTone, fTone * 0.55, box(q - vec2(0.0, 0.038), vec2(0.115, 0.014)));
		fTone = mix(fTone, vec3(0.6, 0.58, 0.52) * (0.8 + 0.3 * d.x), box(q + vec2(0.0, 0.022), vec2(0.036, 0.01)));
		fTone = mix(fTone, vec3(0.5, 0.5, 0.48), box(q - vec2(0.115, -0.05), vec2(0.007)));
		// Somebody has not been home for a while.
		if (d.y > 0.82) fTone = mix(fTone, vec3(0.62, 0.6, 0.55) * (0.7 + 0.5 * d.z), box(q - vec2(0.01, 0.036), vec2(0.09, 0.02)));
		fRough = 0.38;
	} else {
		// Bells, a name beside each, and the grid one speaks into.
		float knobs = bars(p.y + 0.02, 0.036, 0.009, fPx.y);
		float names = band(p.x, -h.x + 0.02, h.x - 0.05, fPx.x) * knobs;
		float round_ = band(p.x, h.x - 0.04, h.x - 0.018, fPx.x) * knobs;
		fTone = mix(fTone, vec3(0.66, 0.64, 0.58), names * step(p.y, h.y - 0.1));
		fTone = mix(fTone, vec3(0.08), round_ * step(p.y, h.y - 0.1));
		float grid = max(bars(p.x, 0.012, 0.003, fPx.x), 0.0) * band(p.y, h.y - 0.08, h.y - 0.03, fPx.y) * band(abs(p.x), -1.0, 0.045, fPx.x);
		fTone *= 1.0 - 0.8 * grid;
		fRough = 0.3;
	}
}

void passage(float kind, float seed) {
	if (kind < 24.5) passFloor(seed);
	else if (kind < 25.5) passSide(seed);
	else if (kind < 26.5) passOver(seed);
	else {
		if (kind < 27.5) {
			fTone *= 0.88 + 0.24 * texture2D(uGrain, vAt * 1.1 + seed * 0.013).a;
			fRough = 0.42;
		} else if (kind < 28.5) passWood(seed);
		else if (kind < 29.5) passPlate(seed);
		else if (kind < 30.5) {
			fRough = 0.3;
			fGlow += (fTone * 0.5 + vec3(0.8, 0.6, 0.38)) * 1.7 * smoothstep(0.15, 0.7, uNight) * step(0.4, dot(fTone, vec3(0.6)));
		} else passStone(seed);
		// Small things take the light of the place they hang at.
		if ((int(vKind.w + 0.5) & 1) != 0)
			sheltered(vec3(vRows.x * 0.1, (vPane.z - 1.5) / 0.8, vPane.w * 4.0), seed);
	}
}
`;
