// The ground floor of a shopping street: piers, large panes over a low base, goods on show, the
// name on a board above.
export const SHOP = /* glsl */ `
/** What stands in the window at g, up from its floor: how much of it, and its colour. */
vec4 goods(vec2 g, float kind, float unit, vec3 d) {
	if (kind > 3.5) return vec4(0.0);
	if (kind < 1.0) {
		// Clothes on figures without a face.
		float cell = floor(g.x / 1.05);
		vec3 t = dice(cell, unit, d.x * 999.0);
		float x = abs(fract(g.x / 1.05) - 0.5 + (t.z - 0.5) * 0.2) * 1.05;
		float y = g.y - 0.05;
		float skirt = t.y > 0.5 ? 0.07 + 0.26 * max(0.9 - y, 0.0) : 0.12;
		float wide = y < 0.9 ? skirt : 0.13 + 0.07 * smoothstep(0.95, 1.35, y) - 0.17 * smoothstep(1.38, 1.5, y);
		float body = band(x, -1.0, wide, fPx.x) * band(y, 0.0, 1.5, fPx.y);
		float head = 1.0 - smoothstep(0.09, 0.09 + 2.0 * fPx.x, length(vec2(x, (y - 1.63) * 0.78)));
		vec3 cloth = mix(vec3(0.05, 0.055, 0.08), 0.3 + 0.24 * cos(6.283 * (t.x + vec3(0.0, 0.1, 0.24))), t.z);
		// Round bodies: darker towards their sides, with folds below the waist.
		cloth *= 1.0 - 0.55 * pow(min(x / max(wide, 0.02), 1.0), 2.0);
		if (t.y > 0.5 && y < 0.9) cloth *= 0.85 + 0.15 * sin(x * 70.0);
		if (y > 0.92 && t.x > 0.4) cloth = mix(vec3(0.62, 0.6, 0.56), cloth.brg, 0.5 * t.y);
		return vec4(mix(cloth, vec3(0.62, 0.58, 0.52), head), max(body, head) * step(t.y, 0.93));
	}
	if (kind < 3.0) {
		// Shelves: books, boxes, bottles.
		float level = floor(g.y / 0.44);
		float y = g.y - level * 0.44;
		float cell = floor(g.x / 0.17);
		vec3 t = dice(cell, unit * 7.0 + level, d.y * 999.0);
		float x = abs(fract(g.x / 0.17) - 0.5) * 0.17;
		vec3 tone = 0.27 + 0.22 * cos(6.283 * (t.z * 0.35 + d.z + vec3(0.0, 0.18, 0.36)));
		float half_ = 0.035 + 0.045 * t.y;
		if (t.x > 0.35) tone = mix(tone, vec3(0.62, 0.58, 0.5), band(y, 0.07, 0.13, fPx.y) * 0.75);
		tone *= (1.0 - 0.5 * pow(min(x / half_, 1.0), 2.0)) * (0.6 + 0.4 * smoothstep(0.44, 0.1, y));
		float board = band(y, -0.1, 0.03, fPx.y);
		float on = band(x, -1.0, half_, fPx.x) * band(y, 0.02, 0.1 + 0.26 * t.x, fPx.y);
		return vec4(mix(tone, vec3(0.34, 0.26, 0.18), board), max(board, on * step(t.z, 0.86)) * step(level, 3.5));
	}
	// A few small things on stands, for the dear shops.
	float cell = floor(g.x / 0.8);
	vec3 t = dice(cell, unit, d.z * 999.0);
	float x = abs(fract(g.x / 0.8) - 0.5) * 0.8;
	float high = 0.3 + 0.6 * t.x;
	float stand = band(x, -1.0, 0.14, fPx.x) * band(g.y, 0.0, high, fPx.y);
	float piece = 1.0 - smoothstep(0.07, 0.07 + 2.0 * fPx.x, length(vec2(x, g.y - high - 0.08)));
	return vec4(mix(vec3(0.55, 0.52, 0.47), vec3(0.5, 0.36, 0.14), piece), max(stand, piece));
}

/** From the pane to the back wall: a low stage with goods, and the shop behind it. */
vec3 display(vec2 q, vec4 size, vec3 d, float kind, float unit, float lit, out vec3 glow) {
	vec3 far;
	// A shop is lit from the whole ceiling, so its far wall is bright, whiter than a living room.
	vec3 back = room(q, size, vec3(0.9 * d.x, d.y, kind > 3.5 ? 0.2 : 0.75), lit, far);
	vec2 g = q + fRay * (0.35 + 0.3 * d.y);
	float spots = 0.35 + 0.65 * pow(0.5 + 0.5 * cos((q.x + fRay.x * 1.5) * 3.7 + d.x * 6.0), 2.0);
	spots *= smoothstep(size.y - 0.6, size.z + 0.4, g.y);
	far = far * 0.6 + mix(vec3(0.42, 0.4, 0.37), vec3(0.3, 0.23, 0.15), d.y) * (0.35 + 0.9 * d.z) * lit * spots
		* (1.0 - 0.5 * step(3.5, kind));
	float stage = size.y + 0.12;
	vec4 ware = goods(vec2(g.x + 40.0, g.y - stage), kind, unit, d);
	ware.a *= step(stage, g.y) * (1.0 - smoothstep(0.03, 0.09, max(fPx.x, fPx.y)) * 0.6);
	float base = band(g.y, size.y - 1.0, stage, fPx.y);
	vec3 lamp = lampOf(0.7 + d.x * 0.2);
	glow = mix(far, ware.rgb * lamp * lit * 1.5, ware.a);
	glow = mix(glow, vec3(0.42, 0.38, 0.32) * lamp * lit * 0.6, base);
	back = mix(back, ware.rgb * 0.35, ware.a);
	return mix(back, vec3(0.2), base);
}

void sign_(vec2 p, vec2 h, vec3 d, vec3 board, vec3 ink, float lit) {
	float on = box(p, h);
	fTone = mix(fTone, board, on);
	fRough = mix(fRough, 0.5, on);
	vec2 cell = vec2(floor(d.x * 2.0), floor(d.y * 16.0));
	float high = 0.44;
	// Along the wall runs to the left for whoever stands in front of it.
	vec2 at = p * vec2(-1.0, 1.0) / vec2(high * 8.0, high) + 0.5;
	if (at.x > 0.02 && at.x < 0.98 && at.y > 0.03 && at.y < 0.97) {
		vec2 uv = (vec2(cell.x, 15.0 - cell.y) + at) / vec2(2.0, 16.0);
		float letter = textureGrad(uSigns, uv, dFdx(vAt) / vec2(high * 16.0, high * 16.0),
			dFdy(vAt) / vec2(high * 16.0, high * 16.0)).r * on;
		fTone = mix(fTone, ink, letter);
		fGlow += letter * ink * lit * 1.6;
	}
}

void shops(float u, float v, float len, float ground, float seed, vec3 house) {
	float units = max(floor((len - 0.6) / (3.7 + house.x * 1.3) + 0.5), 1.0);
	float wide = (len - 0.6) / units;
	float c = clamp(floor((u - 0.3) / wide), 0.0, units - 1.0);
	// Two or three units belong to one shop.
	float shop = floor((c + floor(house.y * 3.0)) / 3.0);
	vec3 d = dice(seed, shop, 31.0);
	vec3 e = dice(seed, shop, 37.0);
	vec3 stone = d.x < 0.4 ? fTone : d.x < 0.75 ? vec3(0.42, 0.39, 0.34) : vec3(0.115, 0.105, 0.095);
	float all = band(v, -9.0, ground - 0.12, fPx.y);
	fTone = mix(fTone, stone * (0.94 + 0.12 * texture2D(uGrain, vAt * 0.6).a), all);
	fRough = mix(fRough, d.x < 0.4 ? 0.9 : 0.5, all);
	vec2 p = vec2(u - 0.3 - (c + 0.5) * wide, v);
	float hx = wide * 0.5 - 0.27;
	float top = ground - 1.0;
	bool entry = mod(c + floor(house.y * 3.0), 3.0) < 0.5 || units < 2.5 && c < 0.5;
	float low = entry && abs(p.x) < 0.62 ? 0.04 : 0.45;
	float open = band(p.x, -hx, hx, fPx.x) * band(v, 0.04, top, fPx.y);
	vec2 q = p + fRay * 0.18;
	float inner = band(q.x, -hx, hx, fPx.x) * band(q.y, low, top - 0.03, fPx.y) * open;
	float every = hx * 2.0 / max(floor(hx * 2.0 / 1.5 + 0.5), 1.0);
	float metal = bars(q.x + hx, every, 0.028, fPx.x);
	if (entry) metal = max(metal, band(abs(abs(q.x) - 0.62), -1.0, 0.035, fPx.x));
	metal = max(metal, 1.0 - band(q.x, 0.05 - hx, hx - 0.05, fPx.x));
	float hour = mod(uHour + 24.0, 24.0);
	float trade = step(8.0, hour) * step(hour, 20.0);
	float lit = max(trade * 0.5, uNight * mix(0.55 * step(e.x, 0.75), 1.0, trade));
	vec3 light;
	float row = floor(e.y * 16.0);
	float kind = row < 4.0 ? 0.0 : row < 10.0 ? 1.0 : row < 14.0 ? 3.0 : 4.0;
	vec3 inside = display(q, vec4(wide * 1.5, 0.35, ground - 0.5, 6.5), e, kind, c, lit, light);
	fTone = mix(fTone, mix(vec3(0.07), inside, inner), open);
	vec3 bar = e.y < 0.6 ? vec3(0.05) : vec3(0.36, 0.28, 0.16);
	fTone = mix(fTone, bar, metal * inner);
	float glass = inner * (1.0 - metal);
	fGlow += light * glass;
	fGlass = max(fGlass * (1.0 - open), glass);
	fRough = mix(fRough, mix(0.35, 0.03, glass), open);
	fSun *= mix(1.0, 0.3 + 0.2 * metal, inner);
	fSky *= mix(1.0, 0.75, open * (1.0 - inner));
	vec3 board = e.z < 0.35 ? vec3(0.03, 0.03, 0.035) : e.z < 0.6 ? vec3(0.62, 0.58, 0.5)
		: e.z < 0.75 ? vec3(0.05, 0.09, 0.07) : e.z < 0.88 ? vec3(0.2, 0.03, 0.03) : stone;
	vec3 ink = dot(board, vec3(0.33)) > 0.3 ? vec3(0.04) : e.x < 0.5 ? vec3(0.8, 0.62, 0.3) : vec3(0.85);
	sign_(vec2(p.x, v - ground + 0.6), vec2(hx + 0.1, 0.29), vec3(e.xy, 0.0), board, ink, uNight * 0.8);
}

/** From far away a row of shops is a dark band, by night a glowing one. */
void shopsFar(float v, float ground, float k) {
	float on = band(v, 0.4, ground - 1.0, fPx.y);
	fTone = mix(fTone, mix(vec3(0.3, 0.28, 0.25), vec3(0.06), on * 0.7), k);
	fGlass = mix(fGlass, on * 0.6, k);
	fGlow = mix(fGlow, vec3(1.0, 0.72, 0.42) * on * 0.3 * uNight, k);
	fRough = mix(fRough, 0.5, k);
}
`;
