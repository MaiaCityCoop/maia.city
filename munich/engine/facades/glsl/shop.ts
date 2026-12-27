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
	if (group.x > (show < 0.5 ? 0.86 : 0.72) || level > 0.5 + group.y * 3.4) return vec4(0.0);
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
	// Each spot throws a round pool on wall and goods; on the floor they run together, and the
	// ceiling they sit in gets only what comes back from below, evenly.
	float pools = 0.4 * smoothstep(0.1, 0.9, size.z - at.y) * mix(0.3, 1.0, smoothstep(0.0, 0.5, at.y - size.y));
	float light = 0.3 + 0.8 * exp(-abs(at.y - size.z + 0.6) * 0.5) * (0.6 + pools * cos(at.x * 4.488) * cos(at.z * 5.712));
	return tone * light * (1.0 - 0.06 * z) + lamps * 5.0;
}

/** A room with nothing to sell in the window: tables laid for guests, chairs, lamps hung low. */
vec4 tables(vec2 g, vec3 d) {
	float n = floor(g.x / 1.9);
	vec3 a = dice(n, d.x * 999.0, 9.0);
	vec2 p = vec2(g.x - (n + 0.5) * 1.9 - (a.x - 0.5) * 0.3, g.y);
	float side = abs(p.x);
	float back = band(side, 0.5, 0.9, fPx.x) * band(p.y, 0.46, 0.92, fPx.y) * (0.45 + 0.55 * bars(p.x, 0.09, 0.024, fPx.x));
	float chair = max(back, band(side, 0.5, 0.9, fPx.x) * band(p.y, 0.42, 0.47, fPx.y));
	chair = max(chair, max(band(abs(side - 0.53), -1.0, 0.018, fPx.x), band(abs(side - 0.87), -1.0, 0.018, fPx.x)) * band(p.y, 0.0, 0.46, fPx.y));
	vec4 c = vec4(0.17, 0.09, 0.045, chair);
	float cloth = band(side, -1.0, 0.44, fPx.x) * band(p.y, d.y < 0.6 ? 0.5 : 0.7, 0.75, fPx.y);
	c = mix(c, vec4(d.y < 0.6 ? vec3(0.8, 0.78, 0.73) : vec3(0.4, 0.26, 0.15), 1.0), cloth);
	c = mix(c, vec4(0.12, 0.07, 0.04, 1.0), band(abs(side - 0.36), -1.0, 0.03, fPx.x) * band(p.y, 0.0, 0.5, fPx.y));
	// A glass, a jar with a flower.
	float small = max(band(abs(p.x - 0.18), -1.0, 0.03, fPx.x) * band(p.y, 0.75, 0.9, fPx.y),
		band(abs(p.x + 0.08), -1.0, 0.045, fPx.x) * band(p.y, 0.75, 0.86, fPx.y));
	c = mix(c, vec4(0.5, 0.48, 0.4, 1.0), small * 0.8);
	float shade_ = band(side, -1.0, 0.08 + (2.12 - p.y) * 0.5, fPx.x) * band(p.y, 1.88, 2.1, fPx.y);
	float cord = band(side, -1.0, 0.008, fPx.x) * step(2.1, p.y);
	c = mix(c, vec4(vec3(0.05), 1.0), cord);
	return mix(c, vec4(d.z < 0.5 ? vec3(1.9, 1.5, 1.0) : vec3(0.12, 0.2, 0.13), 1.0), shade_);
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
	vec4 ware = show > 6.5 ? tables(vec2(b.x + along - q.x, b.y - 0.1), d) : goods(vec2(g.x + along - q.x, g.y - stage), show, d);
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
	vec3 board = d.y < 0.3 ? vec3(0.165, 0.165, 0.172) : d.y < 0.5 ? vec3(0.62, 0.58, 0.5)
		: d.y < 0.64 ? vec3(0.08, 0.16, 0.12) : d.y < 0.78 ? vec3(0.3, 0.06, 0.05) : vec3(0.08, 0.12, 0.25);
	vec3 ink = d.y >= 0.3 && d.y < 0.5 ? vec3(0.03) : d.z < 0.4 ? vec3(0.72, 0.5, 0.2) : vec3(0.85);
	float on = box(p, h), lit = 0.0;
	if (kind >= 0.36 && kind < 0.74) {
		// Letters of metal stand a little off the wall and throw a shadow on it.
		on = 0.0;
		ink = !bright ? vec3(0.78, 0.74, 0.66) : d.z < 0.6 ? vec3(0.035, 0.03, 0.028) : vec3(0.3, 0.17, 0.07);
		float dark = letters(p + vec2(0.03 * sign(fSunAt.x), 0.035), sells, high);
		fSun *= 1.0 - 0.85 * dark;
		fTone *= 1.0 - 0.16 * dark;
		lit = d.z > 0.7 ? 0.5 : 0.0;
	} else if (kind >= 0.74 && kind < 0.88) {
		board = vec3(0.17, 0.17, 0.178);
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
	fSky = mix(fSky, max(fSky, 0.95), on);
	float letter = letters(p, sells, high);
	fTone = mix(fTone, ink, letter);
	fRough = mix(fRough, 0.35, letter);
	fGlow += letter * ink * lit * (0.55 * day + 1.7 * uNight);
	// After dark small lamps over a painted board wash it from above.
	if (lit < 0.25) fGlow += (on * 0.55 + letter * (1.0 - on)) * fTone * lampOf(0.7) * uNight * (0.35 + 0.9 * smoothstep(-h.y, h.y, p.y));
	// Paint and enamel shine a little: they give back some of the sky and of the bright side of the street.
	fGlass = max(fGlass, 0.28 * on * (1.0 - letter));
}

/** Metres of a row of shops that belong to the house's own door, as gateOf in shops.ts. */
float gateWide() {
	bool none = (int(vKind.w + 0.5) & 16) != 0;
	return !none && vKind.x < 5.5 && abs(vKind.x - 4.0) > 0.5 && vRows.y > 0.5 && vSize.x > 7.0 ? 1.8 : 0.0;
}
/** The house's own wall at both ends of a shop: more of it where the shops came later. */
float standWide() { return vKind.x < 1.5 ? 0.26 : gateWide() > 0.0 ? 0.13 : 0.0; }

/** Stone piers, painted wood, or nothing but glass: what holds the panes of a shop. */
vec3 frontOf(float make, vec3 d, float reach, float all, float v, float ground) {
	vec3 stone = d.x < 0.42 ? fTone : d.x < 0.78 ? vec3(0.42, 0.39, 0.34) : d.x < 0.92 ? vec3(0.27, 0.25, 0.22) : vec3(0.2, 0.19, 0.18);
	if (make > 1.5) stone = d.x < 0.22 ? vec3(0.09, 0.165, 0.125) : d.x < 0.4 ? vec3(0.09, 0.125, 0.2)
		: d.x < 0.55 ? vec3(0.24, 0.065, 0.055) : d.x < 0.75 ? vec3(0.18, 0.18, 0.187) : vec3(0.5, 0.49, 0.45);
	else if (make > 0.5 && d.x >= 0.42) stone = d.x < 0.6 && reach < 6.0 ? vec3(0.185, 0.188, 0.196) : d.x < 0.8 ? vec3(0.34, 0.33, 0.31) : vec3(0.2, 0.19, 0.17);
	vec4 g = texture2D(uGrain, vAt * 0.6);
	vec4 far = texture2D(uGrain, vAt * vec2(0.19, 0.07) + d.yz);
	// The street's dust lies on every paint, most of it at the foot, and rain draws it into runs.
	float dust = 0.05 + 0.1 * far.b * g.a + 0.3 * (0.35 + 0.65 * g.a) * exp(-max(v, 0.0) * 2.6);
	stone = mix(stone, vec3(0.31, 0.29, 0.26), make > 0.5 || d.x >= 0.42 ? dust : 0.0);
	fTone = mix(fTone, stone * (0.92 + 0.1 * g.a + 0.08 * g.r), all);
	fRough = mix(fRough, make > 0.5 ? 0.42 : d.x < 0.42 ? 0.9 : 0.5, all);
	if (make > 1.5) {
		// Joiners' work: a cornice over the name and a rail under it.
		ledge(v, ground - 0.24, 0.1, 0.12, stone * 1.3 + 0.01, all);
		ledge(v, ground - 0.99, 0.06, 0.05, stone * 1.2 + 0.01, all);
	}
	return stone;
}

/** The way up to the flats between the shops: a door, its bells, a step. x counts from its middle. */
void houseDoor(float x, float v, float inward, float ground, float seed, vec3 house) {
	door(vec2(x, v), vec2(0.53, min(ground - 0.9, 2.95) * 0.5), dice(seed, 5.0, 23.0), house);
	vec2 p = vec2(x - inward * 0.86, v - 1.42);
	float on = box(p, vec2(0.065, 0.15));
	float knobs = bars(p.y, 0.05, 0.011, fPx.y) * band(abs(p.x - 0.03), -1.0, 0.012, fPx.x);
	fTone = mix(fTone, mix(house.x < 0.5 ? vec3(0.42, 0.32, 0.15) : vec3(0.45), vec3(0.08), knobs), on);
	fRough = mix(fRough, 0.35, on);
	fTone = mix(fTone, vec3(0.4, 0.38, 0.35), band(v, -9.0, 0.13, fPx.y) * band(abs(x), -1.0, 0.74, fPx.x));
}

/** 1 under the round head of an opening hx wide to each side, whose top bows up over its last metres. */
float vault(vec2 p, float hx, float top, float bow) {
	if (bow <= 0.0 || p.y < top - bow) return 1.0;
	vec2 q = vec2(p.x / hx, (p.y - top + bow) / bow);
	return clamp((1.0 - length(q)) * bow / max(fPx.x, fPx.y) + 0.5, 0.0, 1.0);
}

/** The smooth band around an arch. */
void banded(vec2 p, float hx, float top, float bow, vec3 stone) {
	float ring = vault(p, hx + 0.16, top + 0.1, bow + 0.08);
	ring *= band(p.x, -hx - 0.16, hx + 0.16, fPx.x) * band(p.y, 0.5, top + 0.1, fPx.y);
	fTone = mix(fTone, stone * 1.08 + 0.01, ring);
	fLean *= 1.0 - ring;
}

/** A shop window in its frame: size is half its width, its foot, its top and its arch. Gives the glass. */
float framed(vec2 q, vec4 size, float make, vec3 stone, vec3 bar, vec2 own) {
	float hx = size.x, low = size.y, top = size.z, bow = size.w;
	float inner = band(q.x, -hx, hx, fPx.x) * band(q.y, low, top - 0.03, fPx.y) * vault(q, hx, top - 0.03, bow);
	float every = hx * 2.0 / max(floor(hx * 2.0 / 1.5 + 0.5), 1.0);
	float metal = bars(q.x + hx, every, 0.026, fPx.x);
	if (make > 1.5) metal = max(metal, band(abs(q.y - top + 0.62), -1.0, 0.03, fPx.y));
	metal = max(metal, 1.0 - box(q - vec2(0.0, (low + top) * 0.5), vec2(hx, (top - low) * 0.5) - 0.05));
	metal = max(metal, 1.0 - vault(q, hx - 0.06, top - 0.09, bow));
	// Under the pane stands the front's own stone, set back a little.
	fTone = mix(q.y < low ? stone * 0.85 : bar * 0.6 + 0.02, bar, metal * inner);
	fLean = vec2(0.0);
	fSun *= 0.35;
	fSky *= 0.7;
	fRough = 0.4;
	gWave = 0.003;
	vec3 tip = dice(floor((q.x + hx) / every) + own.x * 7.0, own.y, 3.0) - 0.5;
	gTip = tip.xy * vec2(0.03, 0.018) + (fract((q.x + hx) / every) - 0.5) * vec2(0.005, 0.0);
	return inner * (1.0 - metal);
}

/** A house's row of shops, and between them and its wall the way up to its flats. */
void shops(float u, float v, float len, float ground, float seed, vec3 house) {
	float gate_ = gateWide();
	if (gate_ > 0.0) {
		bool first = house.y < 0.5;
		float x = u - (first ? 0.3 + gate_ * 0.5 : len - 0.3 - gate_ * 0.5);
		if (abs(x) < gate_ * 0.5) {
			houseDoor(x, v, first ? 1.0 : -1.0, ground, seed, house);
			return;
		}
		len -= gate_;
		if (first) u -= gate_;
	}
	// A splinter of a wall round a corner holds no shop.
	if (len < 2.6) return;
	float units = max(floor((len - 0.6) / (3.7 + house.x * 1.3) + 0.5), 1.0);
	float wide = (len - 0.6) / units;
	float c = clamp(floor((u - 0.3) / wide), 0.0, units - 1.0);
	vec3 shop = shopAt(c, units, seed, floor(house.y * 4.0) + float(int(vKind.w + 0.5) >> 5) * 4.0);
	// A step that shares no factor with 48, so no two shops of a house sell the same.
	float step_ = 6.0 * (1.0 + floor(house.x * 6.0)) + (house.y < 0.5 ? 1.0 : -1.0);
	float first = floor(house.z * TRADES);
	float sells = vKind.x > 6.5 ? stallOf(first, shop.z) : mod(first + shop.z * step_, TRADES);
	float show = showOf(sells);
	vec3 d = dice(seed, shop.z, 31.0), e = dice(seed, shop.z, 37.0);
	float make = d.y < 0.46 ? 0.0 : d.y < 0.78 ? 1.0 : 2.0;
	float stand = standWide(), count = shop.y - shop.x;
	float mid = 0.3 + (shop.x + shop.y) * 0.5 * wide, reach = count * 0.5 * wide - stand;
	float each = 2.0 * reach / count, start = mid - reach;
	c = clamp(floor((u - start) / each), 0.0, count - 1.0);
	vec2 door = vec2(u - start - (min(floor(e.x * count), count - 1.0) + 0.5) * each, v);
	vec2 p = vec2(make > 0.5 && make < 1.5 ? u - mid : u - start - (c + 0.5) * each, v);
	float hx = (make > 0.5 && make < 1.5 ? reach : each * 0.5) - (make > 1.5 ? 0.17 : 0.27);
	float top = ground - 1.0;
	float all = band(v, -9.0, ground - 0.12, fPx.y) * (stand > 0.0 ? band(abs(u - mid), -1.0, reach, fPx.x) : 1.0);
	vec3 stone = frontOf(make, d, reach, all, v, ground);
	vec3 bar = e.y < 0.5 ? vec3(0.13) : e.y < 0.8 ? vec3(0.34, 0.33, 0.31) : vec3(0.36, 0.28, 0.16);
	if (make > 1.5) bar = stone;
	bool niche = abs(door.x) < 0.68;
	float low = niche && abs(p.x) < 0.62 ? 0.04 : 0.45;
	if (make > 0.5 && make < 1.5) low *= 0.25;
	// Many an old house has arches along the street, with a smooth band around each.
	float bow = vKind.x < 1.5 && make < 0.5 && d.x < 0.78 && house.x > 0.4 ? min(hx * 0.62, 0.95) : 0.0;
	if (bow > 0.0) banded(p, hx, top, bow, stone);
	float open = band(p.x, -hx, hx, fPx.x) * band(v, 0.02, top, fPx.y) * vault(p, hx, top, bow);
	float hour = mod(uHour + 24.0, 24.0);
	float trade = step(8.0, hour) * step(hour, 20.0);
	float day = 1.0 - uNight;
	if (open > 0.0) {
		// By day the street is far brighter than any shop: its lamps only lift the goods out of the dark.
		float lit = max(trade * mix(0.4 + 0.42 * e.z, 0.32 + 0.5 * e.z, uNight), uNight * mix(0.55 * step(e.z, 0.75), 1.0, trade));
		vec3 plain = fTone;
		float rough = fRough;
		vec2 q = p + fRay * 0.18;
		float glass;
		vec4 stick = vec4(0.0);
		if (niche) {
			vec2 r;
			glass = entrance(door, bow > 0.0 ? min(top - bow, 2.7) : top, stone, bar, r);
			q = r + p - door;
			stick = stuck(r, d, e, true);
		} else {
			glass = framed(q, vec4(hx, low, top, bow), make, stone, bar, vec2(shop.z, seed));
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
	if (make > 1.5) fGlass = max(fGlass, 0.28 * all * (1.0 - open));
	hx = reach - 0.22 + stand * 0.6;
	sign_(vec2(u - mid, v - ground + 0.6), vec2(hx + 0.1, 0.29), sells, vec3(d.z, e.yz), stone, day * trade);
}

/** From far away a row of shops is a dark band, by night a glowing one. */
void shopsFar(float v, float ground, float k, vec3 plain) {
	float on = band(v, 0.4, ground - 1.0, fPx.y);
	fTone = mix(fTone, mix(plain, vec3(0.08), on * 0.62), k);
	fGlass = mix(fGlass, on * 0.6, k);
	fGlow = mix(fGlow, vec3(1.0, 0.72, 0.42) * on * 0.3 * uNight, k);
	fRough = mix(fRough, 0.5, k);
}
`;
