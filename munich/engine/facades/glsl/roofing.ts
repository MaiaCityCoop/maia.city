// Roofs: courses of clay tiles, seams of grey sheet and green copper, gravel on flat decks. roofs.ts
// gives every plane its own frame, so ridge, hips, valleys, gutter and roof windows lie where a
// roofer puts them. What is thinner than a pixel fades into the tone it has from far off.
export const ROOFING = /* glsl */ `
/** A plane's place: metres along the foot and up the slope, then from the ridge and both sides. */
vec2 rAt = vec2(0.0);
float rTop = 99.0, rLeft = 99.0, rRight = 99.0, rFoot = 99.0;
/** How the two sides lean: above 0 a hip, below 0 a valley, 0 a gable. */
vec2 rSide = vec2(0.0);

void frameOf(float lean) {
	float low = vRows.x * 0.01 - 4.0, high = vRows.y * 0.01 - 4.0;
	float up = clamp((vAt.y - low) / max(high - low, 0.05), 0.0, 1.0);
	vec2 inset = vRows.zw - 100.0;
	rAt = vec2(vAt.x, vAt.y / lean);
	float long_ = max((high - low) / lean, 0.05);
	rSide = inset / long_;
	vec2 square = 1.0 / sqrt(1.0 + rSide * rSide);
	rLeft = (vAt.x - vSize.z - inset.x * up) * square.x;
	rRight = (vSize.z + vSize.x - inset.y * up - vAt.x) * square.y;
	rTop = (high - vAt.y) / lean;
	rFoot = (vAt.y - low) / lean;
}

/** Stretches of one roof were laid anew at different times: 0 for old, up to 1 for last year. */
float renewed(vec2 at, float seed, vec3 house) {
	float wide = 5.0 + 9.0 * house.x;
	float n = floor(at.x / wide + house.y);
	vec3 d = dice(seed, n, 31.0);
	float up = step(d.y * 9.0 - 2.5, at.y);
	return step(0.62, d.x) * mix(1.0, up, step(0.5, d.z)) * (0.4 + 0.6 * d.z);
}

/** Ridge and hips under their own rounded tiles in mortar, valleys under sheet, a gutter below. */
void edges(vec3 tone, float px) {
	float cap = 1.0 - smoothstep(0.13, 0.13 + px, rTop);
	cap = max(cap, (1.0 - smoothstep(0.12, 0.12 + px, rLeft)) * step(0.25, rSide.x));
	cap = max(cap, (1.0 - smoothstep(0.12, 0.12 + px, rRight)) * step(0.25, rSide.y));
	float joint = bars(rAt.x, 0.36, 0.02, fPx.x) * (1.0 - smoothstep(0.1, 0.3, fPx.x));
	fTone = mix(fTone, tone * (1.16 - 0.5 * joint) + 0.012, cap * min(0.26 / px, 1.0));
	float sink = (1.0 - smoothstep(0.2, 0.2 + px, rLeft)) * step(rSide.x, -0.25);
	sink = max(sink, (1.0 - smoothstep(0.2, 0.2 + px, rRight)) * step(rSide.y, -0.25));
	fTone = mix(fTone, vec3(0.13, 0.135, 0.14), sink * min(0.4 / px, 1.0));
	// Dust and moss gather beside a valley, soot under the ridge.
	fTone *= 1.0 - 0.2 * exp(-max(min(rLeft + 99.0 * step(-0.25, rSide.x), rRight + 99.0 * step(-0.25, rSide.y)), 0.0) * 1.2);
	fTone = mix(fTone, vec3(0.2, 0.205, 0.21), (1.0 - smoothstep(0.14, 0.14 + px, rFoot)) * min(0.3 / px, 1.0));
	// The grid that holds the snow back, on its two rails, and the shade it throws.
	float guard = band(rFoot, 0.74, 0.79, px) + band(rFoot, 0.9, 0.95, px);
	float shade = band(rFoot, 0.52, 0.74, px) * 0.35 * step(0.15, uSun.y);
	float posts = bars(rAt.x, 0.8, 0.03, fPx.x) * band(rFoot, 0.7, 0.98, px);
	fTone = mix(fTone * (1.0 - shade), vec3(0.09, 0.075, 0.065), clamp(guard + posts, 0.0, 1.0) * 0.85);
}

/** One painted window or dormer: its middle and half size, from the slope's own frame. */
void opening(vec2 p, vec3 d, bool dormer, float px) {
	vec2 sun = vec2(dot(uSun.xz, normalize(vec2(vUpward.z, -vUpward.x) + 1e-5)), 0.0);
	if (!dormer) {
		vec2 h = vec2(0.39 + 0.16 * step(0.7, d.x), 0.6);
		fTone = mix(fTone, vec3(0.2, 0.205, 0.21), box(p, h + 0.09));
		float pane = box(p, h);
		fTone = mix(fTone, vec3(0.055, 0.075, 0.1), pane);
		fRough = mix(fRough, 0.12, pane);
		fGlow = vec3(1.0, 0.62, 0.3) * pane * uNight * 0.35 * step(d.y, 0.16);
		return;
	}
	float wide = 0.72 + 0.7 * step(0.72, d.x);
	// Its cheek throws a shadow to the side away from the sun and up the slope.
	float drop = clamp(-sun.x * 2.2, -1.5, 1.5);
	fTone *= 1.0 - 0.52 * box(p - vec2(drop * 0.5, 0.1), vec2(wide + abs(drop) * 0.5, 0.8)) * step(0.05, uSun.y);
	vec3 lid = d.y < 0.55 ? vec3(0.22, 0.225, 0.23) : fTone * 1.05;
	fTone = mix(fTone, lid, box(p - vec2(0.0, 0.22), vec2(wide + 0.12, 0.72)));
	fTone = mix(fTone, vec3(0.56, 0.52, 0.45), box(p + vec2(0.0, 0.66), vec2(wide, 0.17)));
	fTone = mix(fTone, vec3(0.04, 0.05, 0.06), box(p + vec2(0.0, 0.66), vec2(wide * 0.62, 0.12)));
}

/** A terrace cut into the slope: a zinc rim, boards in the shade of its walls, a door behind. */
void terrace(vec2 p) {
	vec2 h = vec2(1.35, 1.05);
	fTone = mix(fTone, vec3(0.24, 0.245, 0.25), box(p, h + 0.14));
	vec3 floor_ = vec3(0.3, 0.25, 0.2) * (0.8 + 0.2 * step(0.5, fract(p.x * 7.0)));
	floor_ *= 1.0 - 0.6 * step(0.05, uSun.y) * box(p + vec2(0.35, 0.3), vec2(1.1, 0.8));
	vec3 back = mix(vec3(0.5, 0.47, 0.42), vec3(0.05, 0.06, 0.075), box(p - vec2(0.2, 0.7), vec2(0.75, 0.3)));
	fTone = mix(fTone, mix(floor_, back, step(0.35, p.y)), box(p, h));
}

/** Windows in uneven rows, from the first row where no model stands in for them. */
void openings(float seed, vec3 house, bool yard, int first, float px) {
	if (rTop > 90.0 || px > 1.6) return;
	float bay = 2.7 + 1.5 * house.y;
	float n = floor(rAt.x / bay);
	float share = house.z < 0.2 ? 0.0 : (yard ? 0.62 : 0.5);
	for (int row = first; row < 3; row++) {
		float r = float(row);
		vec3 d = dice(seed, n, 50.0 + r);
		if (d.z > share * (1.0 - 0.36 * r)) continue;
		bool dormer = row == 0 && house.x < 0.72;
		vec2 middle = vec2((n + 0.5 + (dormer ? 0.0 : (d.x - 0.5) * 0.4)) * bay, row == 0 ? 2.05 + house.x : 2.6 + r * 2.6 + d.y * 0.7);
		// Its whole foot lies on the plane, away from the hips and the ridge.
		float k = middle.x - rAt.x, up = middle.y - rFoot;
		float left = rLeft + k - rSide.x * up, right = rRight - k - rSide.y * up;
		if (min(left, right) < 1.5 || rTop - up < 1.1) continue;
		vec2 p = vec2(rAt.x - middle.x, rFoot - middle.y);
		if (row == 1 && yard && fract(d.y * 7.0) < 0.22 && rTop - up > 2.4) terrace(p);
		else opening(p, d, dormer, px);
	}
}

/** Stones, bitumen in sheets, pale foil: what lies on a flat roof. */
void decks(float seed, vec3 house, int bits, float px) {
	vec4 stones = texture2D(uGrain, vCity.xz * 1.9);
	vec4 wide = texture2D(uGrain, vCity.xz * 0.06 + house.xy);
	vec4 mid = texture2D(uGrain, vCity.xz * 0.23 + house.yx);
	if ((bits & 4) != 0) {
		// The parapet wears a hood of zinc in lengths of two metres.
		fTone = mix(vec3(0.3, 0.31, 0.32), vec3(0.17, 0.13, 0.11), step(0.72, house.z));
		fTone *= 0.86 + 0.24 * mid.a;
		fRough = 0.6;
		return;
	}
	if (house.x < 0.68) fTone *= 0.86 + 0.28 * wide.g + (stones.r - 0.5) * 0.6;
	else {
		// Sheets a metre wide, each from its own roll, sealed along their edges.
		vec2 at = vAt;
		float roll = floor(at.x / 1.05);
		vec3 d = dice(seed, roll, floor(at.y / 7.5 + fract(roll * 0.37)));
		float near_ = 1.0 - smoothstep(0.5, 1.6, px);
		fTone *= 0.9 + 0.22 * wide.g + (d.x - 0.5) * 0.12 * near_;
		fTone *= 1.0 - 0.11 * bars(at.x, 1.05, 0.03, fPx.x);
	}
	// Water stands and dries in the same places every time; dirt keeps to the edges.
	fTone *= 1.0 - 0.12 * smoothstep(0.55, 0.8, mid.a * 0.6 + wide.a * 0.4);
	float rim = min(min(vAt.x, vSize.x - vAt.x), min(vAt.y, vSize.y - vAt.y));
	fTone *= 1.0 - 0.25 * exp(-max(rim, 0.0) * 0.9);
	// Moss starts at the edge, where the water waits, and only in some places.
	float moss = smoothstep(0.6, 0.9, wide.a) * (0.1 + 0.3 * exp(-max(rim, 0.0) * 0.35));
	fTone = mix(fTone, vec3(0.13, 0.13, 0.08), moss);
	fRough = 0.95;
}

void tiles(vec2 at, vec3 n, float seed, vec3 house) {
	vec4 far = texture2D(uGrain, at * 0.031 + house.xy);
	vec4 mid = texture2D(uGrain, at * vec2(0.21, 0.13) + house.yz);
	vec4 run = texture2D(uGrain, vec2(at.x * 0.09, at.y * 0.02) + house.zx);
	// Old roofs lie in beaver tails, small and dense, newer ones in pantiles.
	vec2 tile = house.z < 0.6 ? vec2(0.18, 0.165) : vec2(0.21, 0.32);
	float row = floor(at.y / tile.y);
	float shift = mod(row, 2.0) * 0.5;
	float up = fract(at.y / tile.y);
	vec3 d = dice(floor(at.x / tile.x + shift), row, seed);
	float fine = 1.0 - smoothstep(0.28, 0.75, max(fPx.x / tile.x, fPx.y / tile.y));
	float anew = renewed(at, seed, house);
	// Fresh clay is redder and lighter; old clay goes towards brown and then towards grey.
	fTone = mix(fTone, fTone * vec3(1.36, 1.2, 1.1), anew * 0.75);
	fTone = mix(fTone, vec3(dot(fTone, vec3(0.4, 0.4, 0.2))) * vec3(1.06, 0.99, 0.94), (1.0 - anew) * 0.42 * far.a);
	// Every tile came out of the kiln a little different; a few were replaced last year.
	fTone *= 1.0 + (d.x - 0.5) * 0.4 * fine;
	fTone = mix(fTone, fTone * vec3(1.35, 1.12, 0.95), step(0.955, d.y) * fine);
	float coarse = 1.0 - smoothstep(0.3, 0.8, fPx.y / tile.y);
	float edge = bars(at.y, tile.y, 0.022, fPx.y);
	fTone *= 1.0 - 0.46 * edge * coarse - 0.07 * (1.0 - coarse);
	float side = bars(at.x + shift * tile.x, tile.x, 0.009, fPx.x);
	fTone *= 1.0 - 0.4 * side * fine;
	fLean.y = -0.35 * fine * smoothstep(0.0, 0.25, up);
	fTone *= 0.66 + 0.42 * far.g + 0.26 * mid.a;
	// Lichen and soot run down in the rain, most of all where the sun seldom dries them.
	float moss = smoothstep(0.5, 0.8, run.b * 0.6 + mid.a * 0.4) * (0.4 + 0.4 * step(n.z, -0.2)) * (1.0 - anew * 0.8);
	fTone = mix(fTone, vec3(0.085, 0.08, 0.06), moss * 0.6);
	fRough = 0.86;
}

/** Zinc, painted sheet and copper in standing seams. */
void sheets(vec2 at, float seed, vec3 house, bool copper) {
	vec4 far = texture2D(uGrain, at * 0.031 + house.xy);
	vec4 run = texture2D(uGrain, vec2(at.x * 0.11, at.y * 0.018) + house.zx);
	vec4 thin = texture2D(uGrain, vec2(at.x * 0.42, at.y * 0.05) + house.yx);
	float every = copper ? 0.55 : 0.62;
	float seam = bars(at.x, every, 0.018, fPx.x);
	float fine = 1.0 - smoothstep(0.04, 0.12, fPx.x);
	float x = (fract(at.x / every + 0.5) - 0.5) * every;
	fTone *= 1.0 - 0.3 * seam;
	fLean.x = clamp(x / 0.02, -1.0, 1.0) * step(abs(x), 0.03) * fine * 0.8;
	float sheet = dice(floor(at.x / every + 0.5), floor(at.y / 2.4), seed).x;
	float lap = bars(at.y, 2.4, 0.02, fPx.y);
	fTone *= (0.8 + 0.28 * far.g + 0.16 * (sheet - 0.5) + 0.2 * run.b) * (1.0 - 0.2 * lap);
	if (copper) {
		// Green where the rain spreads, brown and nearly black in the runs under ridge and chimneys.
		fTone = mix(fTone, fTone * vec3(1.2, 1.16, 1.1), smoothstep(0.45, 0.8, far.a));
		fTone = mix(fTone, vec3(0.12, 0.12, 0.09), smoothstep(0.52, 0.86, thin.b * 0.6 + run.b * 0.4) * 0.62);
	} else fTone *= 1.0 - 0.3 * smoothstep(0.55, 0.85, thin.b * 0.55 + run.b * 0.45);
	fRough = copper ? 0.68 : 0.52;
}

/**
 * A roof looks at nothing but the sky, whose blue tints everything on it. A camera set to daylight
 * takes that out again: grey sheet stays grey in a photograph, and clay stays warm.
 */
const vec3 DAYLIGHT = vec3(1.27, 1.04, 0.74), ON_CLAY = vec3(1.05, 1.0, 0.72);
/** Gravel is baked warm and copper green already, so both need less of it. */
const vec3 ON_DECK = vec3(1.14, 1.03, 0.86), ON_COPPER = vec3(1.08, 1.02, 0.92);

void roofing(float cover, float seed) {
	vec3 n = normalize(vUpward);
	float lean = max(sqrt(max(1.0 - n.y * n.y, 0.0)), 0.05);
	vec2 across = normalize(vec2(-n.z, n.x) + 1e-5);
	// Along the eaves, and up the slope: the plane's own frame, else one from its place in the city.
	bool own = vRows.y > 0.5;
	vec2 at = own ? vec2(vAt.x, vAt.y / lean) : vec2(dot(vCity.xz, across), vCity.y / lean);
	fPx = max(vec2(length(vec2(dFdx(at.x), dFdy(at.x))), length(vec2(dFdx(at.y), dFdy(at.y)))), 1e-4);
	vec3 house = dice(seed, 3.0, 8.0);
	int bits = int(vKind.w + 0.5);
	if (cover < 16.5 || lean < 0.12) {
		// The flat top of a very deep house is never tiled.
		if (cover > 16.5) fTone = mix(vec3(0.095, 0.084, 0.074), vec3(0.2, 0.185, 0.165), house.y);
		fPx = max(vec2(length(vec2(dFdx(vAt.x), dFdy(vAt.x))), length(vec2(dFdx(vAt.y), dFdy(vAt.y)))), 1e-4);
		decks(seed, house, bits, max(fPx.x, fPx.y));
		fTone *= ON_DECK;
		return;
	}
	if (cover < 17.5) tiles(at, n, seed, house);
	else sheets(at, seed, house, cover > 18.5);
	vec3 light = cover < 17.5 ? ON_CLAY : cover > 18.5 ? ON_COPPER : DAYLIGHT;
	if (!own) {
		fTone *= light;
		return;
	}
	frameOf(lean);
	vec3 tone = fTone;
	if ((bits & 10) != 0) openings(seed, house, (bits & 1) != 0, (bits & 2) != 0 ? 0 : 1, max(fPx.x, fPx.y));
	edges(tone, fPx.y);
	fTone *= light;
}
`;
