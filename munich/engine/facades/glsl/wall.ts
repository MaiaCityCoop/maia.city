// The wall itself: plaster, stone or brick with its mouldings, and the windows laid out as
// layout.ts counted them. Far away every pattern melts into its own average, so nothing flickers.
export const WALL = /* glsl */ `
vec3 gTrim;

/** A moulding that sticks out: lit from above, dark below, its shadow on the wall under it. */
void ledge(float v, float at, float high, float out_, vec3 tone, float mask) {
	float b = band(v, at, at + high, fPx.y) * mask;
	float t = clamp((v - at) / high, 0.0, 1.0);
	float fine = 1.0 - smoothstep(high * 0.25, high, fPx.y);
	float below = max(at - v, 0.0);
	float near = (1.0 - b) * mask * step(v, at + high * 0.5);
	fSun *= mix(1.0, under(at - v, out_, fPx.y), near);
	fSky *= 1.0 - 0.4 * near * exp(-below / (out_ + 0.02)) * fine;
	fTone = mix(fTone, tone, b);
	fLean.y = mix(fLean.y, (t > 0.72 ? 1.3 : t < 0.4 ? -1.1 : 0.0) * fine, b);
	fSun = mix(fSun, 1.0, b);
}

/** Dressed stone: joints every so far, set off from course to course. */
void joints(float u, float v, float wide, float high, float deep) {
	float row = floor(v / high);
	float shift = mod(row, 2.0) * 0.5 * wide;
	float half_ = 0.014;
	float lying = bars(v, high, half_, fPx.y);
	float upright = bars(u + shift, wide, half_, fPx.x);
	fTone *= 1.0 - deep * max(lying, upright);
	float fine = 1.0 - smoothstep(0.02, 0.05, fPx.y);
	float t = fract(v / high);
	fLean.y += fine * 0.5 * (smoothstep(0.93, 0.965, t) - 1.0 + smoothstep(0.035, 0.07, t));
	vec3 d = dice(floor((u + shift) / wide), row, 91.0);
	fTone *= 1.0 + (d.x - 0.5) * 0.12 * (1.0 - smoothstep(0.15, 0.5, fPx.x));
}

void bricks(float u, float v) {
	const float high = 0.078;
	float row = floor(v / high);
	float shift = mod(row, 2.0) * 0.125;
	float mortar = max(bars(v, high, 0.006, fPx.y), bars(u + shift, 0.25, 0.005, fPx.x));
	float fine = 1.0 - smoothstep(0.03, 0.09, max(fPx.x, fPx.y));
	vec3 d = dice(floor((u + shift) / 0.25 + 0.5), floor(v / high + 0.5), 17.0);
	fTone *= 1.0 + (d.x - 0.5) * 0.5 * fine;
	fTone = mix(fTone, vec3(0.42, 0.39, 0.35), mortar * 0.8);
}

/**
 * Wind and rain at work on plaster: very little, and never the same twice. The two scales of the
 * clouds do not fit into each other, so no blotch comes back along a street.
 */
void weather(float u, float v, float high, vec3 house) {
	vec4 far = texture2D(uGrain, vec2(u, v) * 0.031 + house.xy);
	vec4 near = texture2D(uGrain, vec2(u * 0.83 + v * 0.31, v * 0.83 - u * 0.31) * 0.47 + house.yz);
	vec4 run = texture2D(uGrain, vec2(u * 0.13 + house.z + 0.03 * near.g, v * 0.021 + house.x));
	float soft = 1.0 - smoothstep(0.03, 0.12, max(fPx.x, fPx.y));
	fTone *= 1.0 + (far.g - 0.5) * 0.1 + (near.a - 0.5) * 0.045 * soft;
	// Where a pipe was mended or a scrawl painted over, the new coat is a shade off.
	vec2 at = vec2(u, v) / vec2(5.3, 2.7) + house.zy * 7.0;
	vec3 coat = dice(floor(at.x), floor(at.y), house.x * 900.0);
	vec2 in_ = abs(fract(at) - 0.5 + (coat.yz - 0.5) * 0.3) - 0.16 - 0.16 * coat.zy;
	float patch_ = clamp(0.5 - max(in_.x * 5.3, in_.y * 2.7) / max(fPx.x + fPx.y, 0.02), 0.0, 1.0);
	fTone *= 1.0 + patch_ * step(coat.x, 0.16) * (coat.y - 0.55) * 0.13;
	// Rain washes soot down from the eaves in thin runs; right under them the wall stays clean.
	float fall = smoothstep(high - 7.0, high - 1.2, v) * (1.0 - 0.8 * smoothstep(high - 1.0, high - 0.5, v)) * smoothstep(6.0, 12.0, high);
	fTone *= 1.0 - vec3(0.15, 0.16, 0.17) * smoothstep(0.5, 0.86, run.b) * fall;
	// The foot is grey with splashes and dust, higher in some places than in others.
	float foot = 1.0 - smoothstep(0.05, 0.35 + 1.5 * far.a * near.a, v);
	fTone *= mix(vec3(1.0), vec3(0.62, 0.59, 0.55), foot * 0.8);
	fTone *= 1.0 - 0.07 * (1.0 - smoothstep(0.4, 3.4, v));
	fSky *= 0.72 + 0.28 * smoothstep(-0.1, 1.6, v);
	// Grains of sand, two to five millimetres: only near the eye, and best seen when the sun is low.
	float close = 1.0 - smoothstep(0.0025, 0.009, max(fPx.x, fPx.y));
	fLean += (near.ga - 0.5) * 0.05 * soft;
	if (close > 0.0) {
		vec4 sand = texture2D(uGrain, vec2(u, v) * 1.37 + house.zx);
		vec4 fine = texture2D(uGrain, vec2(v, -u) * 3.1);
		fLean += (vec2(sand.r, fine.r) - 0.5) * 0.42 * close;
		fTone *= 1.0 + (sand.r + fine.r - 1.0) * 0.16 * close;
	}
}

/** What a builder of 1890 put around a window; later ones kept only the outline. */
void surround(vec2 p, vec2 h, float kind, float storey, float column, vec3 house) {
	float d = max(abs(p.x) - h.x, abs(p.y) - h.y);
	float fine = 1.0 - smoothstep(0.03, 0.09, max(fPx.x, fPx.y));
	float wide = kind < 0.5 ? 0.17 : kind < 1.5 ? 0.12 : 0.07;
	float on = box(p, h + wide);
	fTone = mix(fTone, gTrim, on * (kind < 1.5 ? 0.9 : 0.55));
	if (kind < 0.5) {
		// Two steps in the frame, each with a lit and a shaded edge.
		vec2 way = abs(p.x) - h.x > abs(p.y) - h.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
		float step_ = band(d, 0.135, 0.175, 0.01) - band(d, 0.05, 0.08, 0.01);
		fLean += way * step_ * 0.9 * fine * on;
	}
	// Soot runs down from the sill, most of it at both its ends.
	float down = -h.y - p.y;
	vec4 soot = texture2D(uGrain, vec2(p.x * 0.31 + column * 0.37, p.y * 0.04 + storey * 0.21));
	float ends = exp(-pow((abs(p.x) - h.x - 0.1) / 0.1, 2.0));
	float stain = exp(-max(down, 0.0) * (0.9 + 1.6 * soot.g)) * step(0.0, down) * smoothstep(h.x + 0.3, h.x + 0.05, abs(p.x));
	fTone *= 1.0 - stain * (0.2 * smoothstep(0.35, 0.8, soot.b) + 0.16 * ends);
	float sill = band(abs(p.x), -1.0, h.x + (kind < 1.5 ? 0.2 : 0.08), fPx.x);
	ledge(p.y, -h.y - 0.1, 0.1, 0.12, gTrim * 0.94, sill * step(p.y, 0.0));
	if (kind > 0.5) return;
	float hood = band(abs(p.x), -1.0, h.x + 0.3, fPx.x);
	bool noble = storey < 1.5 || (house.y > 0.6 && storey < 2.5);
	if (noble) {
		// The best floor wears gables and arches in turn, or straight hoods.
		float up = p.y - h.y - 0.44;
		float line = mod(column, 2.0) < 0.5 || house.z < 0.35
			? 0.42 * (1.0 - abs(p.x) / (h.x + 0.3))
			: sqrt(max(1.0 - pow(p.x / (h.x + 0.36), 2.0), 0.0)) * 0.62 - 0.27;
		if (house.x > 0.3) {
			float field = band(up, 0.0, line, fPx.y) * hood;
			fTone = mix(fTone, gTrim * 0.86, field);
			float rim = band(up, line - 0.09, line, fPx.y) * hood;
			fTone = mix(fTone, gTrim, rim);
			fLean.y += rim * fine * 0.9;
			fSun *= 1.0 - 0.6 * band(up, line - 0.2, line - 0.09, 0.03) * hood * step(0.0, fSunAt.z);
		}
		ledge(p.y, h.y + 0.34, 0.12, 0.2, gTrim, hood * step(0.0, p.y));
	} else ledge(p.y, h.y + 0.2, 0.09, 0.1, gTrim, hood * step(0.0, p.y) * step(0.4, house.y));
}

void door(vec2 p, float top, vec3 d, vec3 house) {
	vec2 h = vec2(0.72 + d.x * 0.2, top * 0.5);
	p.y -= h.y;
	float arch = step(0.45, house.x);
	float frame = hole(p, h + vec2(0.24, 0.2), arch) ;
	fTone = mix(fTone, gTrim * 0.92, frame);
	float open = hole(p, h, arch);
	if (open <= 0.0) return;
	vec2 q = p + fRay * 0.32;
	float inner = hole(q, h, arch) * open;
	vec3 wood = d.y < 0.4 ? vec3(0.13, 0.07, 0.035) : d.y < 0.7 ? vec3(0.035, 0.07, 0.05) : vec3(0.09, 0.025, 0.02);
	float light = q.y - h.y * 0.42;
	vec2 leaf = abs(vec2(abs(q.x) - h.x * 0.5, mod(q.y + h.y, 0.85) - 0.42));
	float fine = 1.0 - smoothstep(0.02, 0.05, fPx.x);
	float panel = band(max(leaf.x - h.x * 0.32, leaf.y - 0.3), -0.02, 0.02, fPx.x) * step(light, 0.0);
	float gap = band(abs(q.x), -1.0, 0.012, fPx.x);
	vec3 tone = wood * (1.0 - 0.6 * max(panel, gap) * fine);
	float pane = band(light, 0.06, 2.0, fPx.y) * (1.0 - gap) * inner;
	tone = mix(tone, vec3(0.02), pane);
	fTone = mix(fTone * mix(1.0, 0.8, open), tone, inner);
	fGlow += pane * uNight * vec3(1.0, 0.66, 0.34) * 0.7;
	fGlass = max(fGlass, pane);
	fRough = mix(fRough, mix(0.42, 0.05, pane), inner);
	vec2 s = q + fSunAt.xy / max(fSunAt.z, 0.05) * 0.32;
	fSun *= mix(1.0, hole(s, h, arch), inner);
	fSky *= mix(1.0, 0.6, open);
}

/** A rainwater pipe down the end of the wall, copper or zinc. */
void pipe(float u, float high, vec3 house) {
	float x = u - 0.22;
	float on = band(abs(x), -1.0, 0.055, fPx.x);
	fSun *= 1.0 - 0.8 * band(x * sign(-fSunAt.x), 0.05, 0.05 + 0.1 * abs(fSunAt.x) / max(fSunAt.z, 0.2), fPx.x + 0.01);
	fTone = mix(fTone, house.z < 0.5 ? vec3(0.16, 0.12, 0.09) : vec3(0.3, 0.31, 0.32), on);
	fLean.x = mix(fLean.x, x / 0.055 * 1.4 * (1.0 - smoothstep(0.03, 0.08, fPx.x)), on);
	fRough = mix(fRough, 0.5, on);
}
`;
