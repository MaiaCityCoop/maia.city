// The ground floor of a shopping street. Some panes in a row are one shop: one front of stone, wood
// or glass, one name over its whole width, one trade in its windows, one door with its papers.
import { ATLAS } from '../goods/atlas';

export const SHOP = /* glsl */ `
${ATLAS}
/** The panes from and to that belong to the same shop as pane c, and the shop's number. */
vec3 shopAt(float c, float units, float seed, float shift) {
	float b = floor((c + shift) / 4.0), i = c + shift - b * 4.0;
	vec3 wall = step(dice(seed, b, 29.0), vec3(0.42, 0.5, 0.42));
	float from = i > 2.5 && wall.z > 0.5 ? 3.0 : i > 1.5 && wall.y > 0.5 ? 2.0 : i > 0.5 && wall.x > 0.5 ? 1.0 : 0.0;
	float to = i < 0.5 && wall.x > 0.5 ? 1.0 : i < 1.5 && wall.y > 0.5 ? 2.0 : i < 2.5 && wall.z > 0.5 ? 3.0 : 4.0;
	float start = b * 4.0 - shift;
	return vec3(max(start + from, 0.0), min(start + to, units), b * 4.0 + from);
}

/** What stands in the window at g, up from its floor: how much of it, and its colour. */
vec4 goods(vec2 g, float show, vec3 d) {
	if (show > 6.5) return vec4(0.0);
	vec3 strip = stripOf(show);
	float along = g.x + d.x * 97.0;
	if (show < 0.5) {
		// Men's clothes hang in one half of the strip, dresses in the other.
		vec3 t = d.yzx;
		float skirt = t.y > 0.5 ? 1.0 : 0.0;
		along = mod(along, 8.0) + skirt * 8.0;
	}
	if (show > 5.5) return cutOut(vec2(along, g.y), strip);
	// Everything small stands on boards over each other; bread and leather on two broad ones.
	bool broad = show < 2.5;
	float every = show < 0.5 ? 9.0 : broad ? 0.72 : 0.46;
	float foot = show < 0.5 ? 0.0 : broad ? 0.35 : show > 4.5 ? 0.55 : 0.1;
	float level = floor((g.y - foot) / every);
	if (level < 0.0 || level > (broad || show > 4.5 ? 1.5 : 3.5)) return vec4(0.0);
	// A window is dressed in groups with room between them, not filled like a store.
	vec3 group = dice(floor(g.x / 1.45 + d.y), d.z * 999.0, 5.0);
	if (show > 0.5 && (group.x > 0.72 || level > 0.5 + group.y * 3.4)) return vec4(0.0);
	float y = g.y - foot - level * every;
	vec4 ware = cutOut(vec2(along + level * 3.37, y - 0.02), strip);
	if (show < 0.5) return ware;
	float board = band(y, -0.1, 0.024, fPx.y);
	vec3 plank = d.z < 0.4 ? vec3(0.6, 0.58, 0.54) : d.z < 0.75 ? vec3(0.3, 0.19, 0.11) : vec3(0.08);
	return mix(ware, vec4(plank, 1.0), board);
}

/** The shop itself behind its window: shelves along the walls, spots under the ceiling. */
vec3 hall(vec2 q, vec4 size, float show, vec3 d) {
	vec2 side = vec2(fRay.x > 0.0 ? size.x : -size.x, fRay.y > 0.0 ? size.z : size.y);
	vec2 t = abs((side - q) / fRay);
	float z = min(min(t.x, t.y), size.w);
	vec3 at = vec3(q + fRay * z, z);
	vec3 tone = d.x < 0.55 ? vec3(0.74, 0.71, 0.65) : d.x < 0.8 ? vec3(0.42, 0.3, 0.2) : vec3(0.2, 0.22, 0.24);
	float soft = max(fPx.x, fPx.y) * 3.0;
	float lamps = 0.0;
	if (t.y < min(t.x, size.w)) {
		if (fRay.y > 0.0) {
			tone = vec3(0.55);
			lamps = 1.0 - smoothstep(0.05, 0.09 + soft, length((fract(at.xz / vec2(1.4, 1.1)) - 0.5) * 1.25));
		} else tone = d.y < 0.5 ? vec3(0.34, 0.24, 0.15) : vec3(0.4, 0.39, 0.37);
	} else if (show < 6.5) {
		float along = t.x < size.w ? at.z + 31.0 : at.x;
		vec4 ware = goods(vec2(along + 5.3, at.y - 0.25), show, d.yzx);
		tone = mix(tone, ware.rgb, ware.a * 0.9);
	} else tone = mix(tone, vec3(0.22, 0.12, 0.07), step(at.y, 1.5) * 0.85);
	float light = 0.3 + 0.8 * exp(-abs(at.y - size.z + 0.6) * 0.5) * (0.6 + 0.4 * cos(at.x * 4.4) * cos(at.z * 5.7));
	return tone * light * (1.0 - 0.06 * z) + lamps * 5.0;
}

/** From the pane to the back wall: goods on a stage, now and then a screen behind them, the hall. */
vec3 display(vec2 q, float along, vec4 size, vec3 d, float show, float lit, out vec3 glow) {
	vec3 lamp = mix(lampOf(0.62 + d.x * 0.34), vec3(1.0, 0.95, 0.89), 0.6);
	vec3 far = hall(q, size, show, d) * lamp * lit * 1.7;
	float deep = 0.35 + 0.3 * d.y;
	vec2 g = q + fRay * deep;
	vec2 b = q + fRay * (deep + 0.55);
	float stage = size.y + 0.1;
	float spots = 0.45 + 0.75 * pow(0.5 + 0.5 * cos((b.x + along - q.x) * 3.1 + d.x * 6.0), 2.0) * smoothstep(size.y, size.z, b.y);
	vec3 back = vec3(0.0);
	if (d.z < 0.42 && (show < 2.5 || abs(show - 5.0) < 0.5)) {
		// A screen closes the window off; the lamps draw their cones on it.
		vec3 cloth = d.x < 0.5 ? vec3(0.62, 0.59, 0.53) : d.x < 0.75 ? vec3(0.25, 0.29, 0.31) : vec3(0.36, 0.16, 0.12);
		float on = 1.0 - smoothstep(size.z - 0.75, size.z - 0.72, b.y);
		far = mix(far, cloth * lamp * lit * spots, on);
		back = cloth * 0.12 * on;
	}
	vec4 ware = goods(vec2(g.x + along - q.x, g.y - stage), show, d);
	glow = mix(far, ware.rgb * lamp * lit * (0.7 + 0.7 * spots), ware.a);
	back = mix(back, ware.rgb * 0.3, ware.a);
	float base = band(g.y, size.y - 2.0, stage, fPx.y);
	glow = mix(glow, vec3(0.42, 0.38, 0.32) * lamp * lit * 0.5, base);
	return mix(back, vec3(0.2), base);
}

/** The papers on a shop's glass at p, metres from the door's middle: hours, stickers, a poster. */
vec4 stuck(vec2 p, vec3 d, vec3 e, bool door) {
	vec4 a = vec4(0.0);
	if (door) a = paper(p - vec2(0.12, 1.42), 1.0 + floor(d.x * 2.0), 0.3);
	else {
		a = paper(p - vec2(-0.95, 1.5), 0.0, 0.36);
		vec4 more = d.y < 0.45 ? paper(p - vec2(1.35 + d.z, 1.25), 5.0 + floor(e.y * 7.0), 0.78) : vec4(0.0);
		a = mix(a, more, more.a);
	}
	return a;
}

/** The niche with the door in it: p counts from its middle. Tells its glass and where the eye goes on. */
float entrance(vec2 p, float top, vec3 stone, vec3 bar, out vec2 q) {
	const float IN = 0.45, WIDE = 0.68;
	q = p + fRay * IN;
	if (abs(q.x) > WIDE || q.y > top || q.y < 0.0) {
		// A side, the lintel or the step.
		fTone = q.y < 0.0 ? vec3(0.3, 0.29, 0.27) : stone * 0.8 + 0.03;
		fLean = abs(q.x) > WIDE ? vec2(-3.0 * sign(q.x), 0.0) : vec2(0.0);
		fSky *= 0.6;
		fSun *= 0.25;
		return 0.0;
	}
	float leaf = min(top - 0.1, 2.25);
	float wood = 1.0 - box(q - vec2(0.0, leaf * 0.5), vec2(WIDE - 0.09, leaf * 0.5 - 0.02));
	wood = max(wood * (1.0 - box(q - vec2(0.0, (leaf + top) * 0.5), vec2(WIDE - 0.07, (top - leaf) * 0.5 - 0.05))),
		band(q.y, -1.0, 0.16, fPx.y));
	float grip = band(abs(q.x - 0.46), -1.0, 0.017, fPx.x) * band(q.y, 0.8, 1.45, fPx.y);
	fTone = mix(fTone, mix(bar, vec3(0.55), grip), max(wood, grip));
	fRough = 0.4;
	fSky *= 0.6;
	fSun *= 0.3;
	return 1.0 - max(wood, grip);
}

/** The name: on a board, as letters on the wall itself, lit on dark glass, or on a lit box. */
void sign_(vec2 p, vec2 h, float sells, vec3 d, vec3 stone, float day) {
	float share = nameWide(sells);
	float high = min(0.62 + 0.2 * d.z, 2.0 * h.x * 0.84 / max(share * 8.0, 0.5));
	// Nobody paints a board of ten metres: a long front bears letters.
	float kind = h.x > 5.2 && d.x < 0.36 ? 0.36 + d.x : d.x;
	bool bright = dot(stone, vec3(0.33)) > 0.16;
	vec3 board = d.y < 0.3 ? vec3(0.02, 0.02, 0.024) : d.y < 0.5 ? vec3(0.62, 0.58, 0.5)
		: d.y < 0.64 ? vec3(0.03, 0.07, 0.05) : d.y < 0.78 ? vec3(0.2, 0.025, 0.02) : vec3(0.03, 0.05, 0.12);
	vec3 ink = d.y >= 0.3 && d.y < 0.5 ? vec3(0.03) : d.z < 0.4 ? vec3(0.72, 0.5, 0.2) : vec3(0.85);
	float on = box(p, h), lit = 0.0;
	if (kind >= 0.36 && kind < 0.74) {
		// Letters of metal stand a little off the wall and throw a shadow on it.
		on = 0.0;
		ink = !bright ? vec3(0.78, 0.74, 0.66) : d.z < 0.6 ? vec3(0.035, 0.03, 0.028) : vec3(0.3, 0.17, 0.07);
		float dark = letters(p + vec2(0.03 * sign(fSunAt.x), 0.035), sells, high);
		fTone *= 1.0 - 0.5 * dark;
		lit = d.z > 0.7 ? 0.5 : 0.0;
	} else if (kind >= 0.74 && kind < 0.88) {
		board = vec3(0.018);
		ink = d.y < 0.6 ? vec3(0.95, 0.93, 0.88) : d.y < 0.8 ? vec3(0.9, 0.12, 0.06) : vec3(0.1, 0.35, 0.9);
		lit = 1.0;
	} else if (kind >= 0.88) {
		on = box(p, vec2(share * high * 4.0 + 0.3, h.y));
		board = d.y < 0.6 ? vec3(0.86, 0.85, 0.8) : vec3(0.05, 0.22, 0.4);
		ink = d.y < 0.6 ? vec3(0.02, 0.05, 0.12) : vec3(0.9);
		fGlow += board * on * (0.16 * day + 0.7 * uNight);
	}
	// An edge that catches the light makes a board of it.
	float rim = on * (1.0 - box(p, h - 0.025));
	fTone = mix(fTone, board * (1.0 + 0.8 * rim), on);
	fLean.y = mix(fLean.y, sign(p.y) * 0.7 * rim, on);
	fRough = mix(fRough, 0.42, on);
	float letter = letters(p, sells, high);
	fTone = mix(fTone, ink, letter);
	fRough = mix(fRough, 0.35, letter);
	fGlow += letter * ink * lit * (0.55 * day + 1.7 * uNight);
}

/** Stone piers, painted wood, or nothing but glass: what holds the panes of a shop. */
vec3 frontOf(float make, vec3 d, vec2 p, float ground, float all) {
	vec3 stone = d.x < 0.42 ? fTone : d.x < 0.78 ? vec3(0.42, 0.39, 0.34) : d.x < 0.92 ? vec3(0.27, 0.25, 0.22) : vec3(0.1, 0.095, 0.09);
	if (make > 1.5) stone = d.x < 0.22 ? vec3(0.025, 0.055, 0.04) : d.x < 0.4 ? vec3(0.02, 0.03, 0.06)
		: d.x < 0.55 ? vec3(0.12, 0.02, 0.018) : d.x < 0.75 ? vec3(0.025) : vec3(0.5, 0.49, 0.45);
	else if (make > 0.5 && d.x >= 0.42) stone = d.x < 0.56 ? vec3(0.045, 0.046, 0.05) : d.x < 0.8 ? vec3(0.34, 0.33, 0.31) : vec3(0.2, 0.19, 0.17);
	vec4 g = texture2D(uGrain, vAt * 0.6);
	fTone = mix(fTone, stone * (0.92 + 0.1 * g.a + 0.08 * g.r), all);
	fRough = mix(fRough, make > 0.5 ? 0.42 : d.x < 0.42 ? 0.9 : 0.5, all);
	return stone;
}

void shops(float u, float v, float len, float ground, float seed, vec3 house) {
	float units = max(floor((len - 0.6) / (3.7 + house.x * 1.3) + 0.5), 1.0);
	float wide = (len - 0.6) / units;
	float c = clamp(floor((u - 0.3) / wide), 0.0, units - 1.0);
	vec3 shop = shopAt(c, units, seed, floor(house.y * 4.0));
	// A step that shares no factor with 48, so no two shops of a house sell the same.
	float step_ = 6.0 * (1.0 + floor(house.x * 6.0)) + (house.y < 0.5 ? 1.0 : -1.0);
	float sells = mod(floor(house.z * TRADES) + shop.z * step_, TRADES), show = showOf(sells);
	vec3 d = dice(seed, shop.z, 31.0), e = dice(seed, shop.z, 37.0);
	float make = d.y < 0.46 ? 0.0 : d.y < 0.78 ? 1.0 : 2.0;
	float mid = 0.3 + (shop.x + shop.y) * 0.5 * wide, reach = (shop.y - shop.x) * 0.5 * wide;
	float gate = shop.x + min(floor(e.x * (shop.y - shop.x)), shop.y - shop.x - 1.0);
	vec2 door = vec2(u - 0.3 - (gate + 0.5) * wide, v);
	vec2 p = vec2(make > 0.5 && make < 1.5 ? u - mid : u - 0.3 - (c + 0.5) * wide, v);
	float hx = (make > 0.5 && make < 1.5 ? reach : wide * 0.5) - (make > 1.5 ? 0.17 : 0.27);
	float top = ground - 1.0;
	vec3 stone = frontOf(make, d, p, ground, band(v, -9.0, ground - 0.12, fPx.y));
	vec3 bar = e.y < 0.5 ? vec3(0.045) : e.y < 0.8 ? vec3(0.34, 0.33, 0.31) : vec3(0.36, 0.28, 0.16);
	if (make > 1.5) bar = stone;
	bool niche = abs(door.x) < 0.68;
	float low = niche && abs(p.x) < 0.62 ? 0.04 : 0.45;
	if (make > 0.5 && make < 1.5) low *= 0.25;
	float open = band(p.x, -hx, hx, fPx.x) * band(v, 0.02, top, fPx.y);
	float hour = mod(uHour + 24.0, 24.0);
	float trade = step(8.0, hour) * step(hour, 20.0);
	float day = 1.0 - uNight;
	if (open > 0.0) {
		float lit = max(trade * (0.32 + 0.5 * e.z), uNight * mix(0.55 * step(e.z, 0.75), 1.0, trade));
		vec3 plain = fTone;
		float rough = fRough;
		vec2 q = p + fRay * 0.18;
		float glass;
		vec4 stick = vec4(0.0);
		if (niche) {
			vec2 r;
			glass = entrance(door, top, stone, bar, r);
			q = r + p - door;
			stick = stuck(r, d, e, true);
		} else {
			float inner = band(q.x, -hx, hx, fPx.x) * band(q.y, low, top - 0.03, fPx.y);
			float every = hx * 2.0 / max(floor(hx * 2.0 / 1.5 + 0.5), 1.0);
			float metal = bars(q.x + hx, every, 0.026, fPx.x);
			if (make > 1.5) metal = max(metal, band(abs(q.y - top + 0.62), -1.0, 0.03, fPx.y));
			metal = max(metal, 1.0 - box(q - vec2(0.0, (low + top) * 0.5), vec2(hx, (top - low) * 0.5) - 0.05));
			glass = inner * (1.0 - metal);
			// Under the pane stands the front's own stone, set back a little.
			fTone = mix(q.y < low ? stone * 0.85 : bar * 0.6 + 0.02, bar, metal * inner);
			fLean = vec2(0.0);
			fSun *= 0.35;
			fSky *= 0.7;
			fRough = 0.4;
			gWave = 0.007;
			vec3 tip = dice(floor((q.x + hx) / every) + shop.z * 7.0, seed, 3.0) - 0.5;
			gTip = tip.xy * vec2(0.03, 0.018) + (fract((q.x + hx) / every) - 0.5) * vec2(0.012, 0.0);
			stick = stuck(door + fRay * 0.17, d, e, false);
		}
		if (glass > 0.0) {
			vec3 light;
			vec3 inside = display(q, u + q.x - p.x, vec4(reach * 1.6, 0.35 * step(0.2, low), ground - 0.55, 6.5), e, show, lit, light);
			fTone = mix(fTone, mix(inside, stick.rgb, stick.a), glass);
			fGlow += (light * (1.0 - stick.a) + stick.rgb * stick.a * lit * 0.15) * glass;
			fGlass = glass * (1.0 - 0.8 * stick.a);
			fRough = mix(fRough, 0.04, glass);
			fSky = mix(fSky, 0.9, glass * stick.a);
		}
		fTone = mix(plain, fTone, open);
		fRough = mix(rough, fRough, open);
		fGlass *= open;
		fGlow *= open;
	} else fGlass = 0.0;
	hx = reach - 0.22;
	sign_(vec2(u - mid, v - ground + 0.6), vec2(hx + 0.1, 0.29), sells, vec3(d.z, e.yz), stone, day * trade);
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
