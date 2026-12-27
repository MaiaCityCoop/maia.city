// One window: the hole in the wall, its reveal, the casements, and a room behind the panes.
export const WINDOW = /* glsl */ `
/** The opening's shape: a rectangle, or one with a round head. */
float hole(vec2 p, vec2 h, float arch) {
	float r = box(p, h);
	float up = p.y - (h.y - h.x);
	if (arch > 0.5 && up > 0.0)
		r = clamp((h.x - length(vec2(p.x, up))) / max(fPx.x, fPx.y) + 0.5, 0.0, 1.0);
	return r;
}

vec3 lampOf(float d) {
	return d < 0.25 ? vec3(1.0, 0.47, 0.17) : d < 0.62 ? vec3(1.0, 0.58, 0.27) : d < 0.9 ? vec3(1.0, 0.74, 0.46) : vec3(0.82, 0.9, 1.0);
}

/** How many rooms are lit at this hour: homes in the evening, offices until they close. */
float litShare(bool work) {
	float h = uHour < 12.0 ? uHour + 24.0 : uHour;
	float home = 0.5 * (1.0 - smoothstep(21.5, 25.5, h)) + 0.03
		+ 0.3 * smoothstep(29.0, 30.5, h);
	float desk = 0.45 * (1.0 - smoothstep(18.0, 22.5, h)) + 0.12 + 0.4 * smoothstep(30.0, 32.0, h);
	return work ? desk : home;
}

/** Where the room's lamp stands or hangs, and how bright it is: read for the cloth before it. */
vec3 gLamp;

/** Looks through the pane at q into a room; size is its width, floor, ceiling and depth. */
vec3 room(vec2 q, vec4 size, vec3 d, float lit, out vec3 glow) {
	vec2 side = vec2(fRay.x > 0.0 ? size.x : -size.x, fRay.y > 0.0 ? size.z : size.y);
	vec2 t = (side - q) / fRay;
	float z = min(min(abs(t.x), abs(t.y)), size.w);
	vec3 at = vec3(q + fRay * z, z);
	vec3 paint = mix(vec3(0.74, 0.68, 0.58), vec3(0.6, 0.62, 0.62), d.x);
	vec3 tone = paint;
	float bulb = 0.0;
	if (z >= size.w - 1e-3) {
		// A cupboard and a picture on the far wall.
		float high = size.y + mix(0.8, 2.0, d.y);
		tone = mix(tone, vec3(0.28, 0.17, 0.1), step(at.y, high) * step(abs(at.x - d.z + 0.5), 0.7));
		tone = mix(tone, d.zxy * 0.6, step(abs(at.y - size.y - 1.75), 0.28) * step(abs(at.x + d.x - 0.2), 0.36));
	} else if (abs(t.y) < abs(t.x)) tone = fRay.y > 0.0 ? vec3(0.8) : vec3(0.3, 0.2, 0.12);
	// It hangs from the ceiling, or stands low beside a chair and leaves the ceiling dim.
	vec3 lamp = d.y < 0.55 ? vec3((d.y - 0.3) * size.x, size.z - 0.6, size.w * 0.45)
		: vec3((d.y < 0.78 ? -0.55 : 0.55) * size.x, size.y + 1.35, size.w * 0.6);
	gLamp = vec3(lamp.xy, 0.35 + 0.95 * fract(d.y * 7.31 + d.x * 3.7));
	// The lamp itself hangs there as a small bright shade.
	vec2 off = q + fRay * lamp.z - lamp.xy;
	bulb = (1.0 - smoothstep(0.13, 0.17 + 2.0 * fPx.x, length(off * vec2(1.0, 1.5)))) * step(lamp.z, z);
	float far = length(at - lamp);
	glow = (tone * (0.12 + 1.7 / (1.0 + far * far * 0.8)) + bulb * 2.2) * lampOf(d.z) * lit * gLamp.z;
	return tone * 0.32 * exp(-z * 0.55);
}

/** Cloth behind the pane: how much of the room it hides, and how it folds. */
float curtain(vec2 q, vec2 h, vec3 d, out float fold) {
	float wavy = sin(q.x * 58.0 + d.y * 9.0 + 1.6 * sin(13.0 * q.x + d.z * 20.0));
	fold = 0.84 + 0.16 * wavy * (1.0 - smoothstep(0.01, 0.035, fPx.x));
	if (d.x < 0.36) return 0.93 * smoothstep(-0.015, 0.015, abs(q.x) - h.x * (0.42 + 0.5 * d.y));
	if (d.x < 0.66) return 0.6;
	if (d.x < 0.8) return 0.96 * step(h.y * (1.0 - 1.7 * d.y), q.y);
	// A short net before the lower half, against looks from across the street.
	if (d.x < 0.93) return 0.78 * step(q.y, h.y * (0.1 * d.z - 0.12));
	return 0.0;
}

/**
 * A blind of slats before the panes. Houses either have them or not; how far each is let down is
 * its tenant's own business. Gives how much of the pane it hides, and the slats' tone.
 */
float blind(vec2 p, vec2 h, float arch, vec3 d, float kind, float seed, out vec3 tone) {
	vec3 of_ = dice(seed, 9.0, 61.0);
	tone = of_.y < 0.5 ? vec3(0.56, 0.55, 0.52) : of_.y < 0.75 ? vec3(0.62, 0.58, 0.49) : vec3(0.3, 0.31, 0.31);
	if (arch > 0.5 || of_.x > (kind < 0.5 ? 0.34 : kind < 1.5 ? 0.42 : kind < 3.5 ? 0.66 : 0.3)) return 0.0;
	float n = fract(d.z * 17.0 + d.y * 5.0);
	float down = n < 0.4 ? 0.0 : n < 0.62 ? 0.12 + 0.3 * d.x : n < 0.8 ? 0.45 + 0.35 * d.x : 0.985;
	vec2 r = p + fRay * 0.06;
	float edge = h.y - 2.0 * h.y * down;
	float on = band(r.y, edge, h.y, fPx.y) * band(abs(r.x), -1.0, h.x - 0.02, fPx.x) * step(0.01, down);
	float every = kind < 1.5 ? 0.045 : 0.075;
	float fine = 1.0 - smoothstep(every * 0.18, every * 0.42, fPx.y);
	float t = fract((r.y - edge) / every);
	tone *= 1.0 - fine * 0.55 * smoothstep(0.3, 0.0, t) - 0.12 * (1.0 - fine);
	tone *= 0.93 + 0.1 * d.y;
	// The heavy bottom rail.
	tone = mix(tone, tone * 0.6, band(r.y, edge, edge + 0.035, fPx.y));
	return on;
}

/**
 * Draws the window whose middle is at p = 0. h is half its size, depth how deep the panes sit,
 * style its joinery (0 old with a transom, 1 plain casements, 2 one large pane).
 */
void window(vec2 p, vec2 h, float depth, float arch, float style, vec3 frame, vec4 size, vec3 d,
	bool work) {
	float open = hole(p, h, arch);
	if (open <= 0.0) return;
	vec2 q = p + fRay * depth;
	float inner = hole(q, h, arch);
	// The reveal: which of its sides the eye meets first decides where it faces.
	vec2 t = abs((vec2(fRay.x > 0.0 ? h.x : -h.x, fRay.y > 0.0 ? h.y : -h.y) - p) / fRay);
	vec2 lean = t.x < t.y ? vec2(fRay.x > 0.0 ? -4.0 : 4.0, 0.0) : vec2(0.0, fRay.y > 0.0 ? -4.0 : 4.0);
	fLean = mix(fLean, lean * (1.0 - inner), open);
	fTone = mix(fTone, mix(fTone * 0.94, vec3(0.62), 0.25), open * (1.0 - inner));
	fSky = mix(fSky, mix(0.62, 0.7, inner), open);
	float glass = open * inner;
	if (glass <= 0.0) return;
	vec2 s = q + fSunAt.xy / max(fSunAt.z, 0.05) * depth;
	float sun = fSunAt.z > 0.0 ? hole(s, h, arch) : 0.0;
	vec3 e = dice(d.x * 4096.0, d.y * 4096.0, 7.0);
	// One tenant's windows wear the same cloth, and nearly half of all wear none.
	e.xz = d.x < 0.75 ? gFlat.xy : e.xz;
	e.x = e.x < 0.4 ? 0.95 : (e.x - 0.4) * 1.55;
	vec3 tip = dice(d.y * 4096.0, d.z * 4096.0, style < 1.5 ? (q.x > 0.0 ? 12.0 : 11.0) : 10.0) - 0.5;
	// Wood: a frame, the middle post, a transom above two thirds, thin bars in the old ones.
	float post = style < 1.5 ? band(abs(q.x), -1.0, 0.05, fPx.x) : 0.0;
	if (style < 1.5 && h.x > 0.74) post = band(abs(abs(q.x) - h.x * 0.36), -1.0, 0.05, fPx.x);
	else if (style > 0.5 && style < 1.5 && gJoin.z > 0.6) post = band(abs(q.x - h.x * 0.36), -1.0, 0.045, fPx.x);
	float beam = style < 0.5 ? band(abs(q.y - h.y * 0.36), -1.0, 0.045, fPx.y) : 0.0;
	float wood = max(max(1.0 - hole(q, h - 0.075, arch), post), beam);
	{
		// A joiner makes a whole house alike; here and there a window was replaced since.
		vec3 d = e.y > 0.93 ? d : gJoin;
		if (style < 0.5 && d.y > 0.55)
			wood = max(wood, 0.8 * bars(q.y + h.y, h.y * 0.45, 0.014, fPx.y) * step(q.y, h.y * 0.36));
	}
	float groove = band(abs(abs(q.x) - 0.05), -1.0, 0.008, fPx.x) * step(style, 1.5);
	// The casement sits in its frame with a step that throws a line of shade.
	vec2 rim = abs(vec2(style < 1.5 ? abs(q.x) - h.x * 0.5 - 0.02 : q.x, q.y));
	vec2 in_ = vec2(style < 1.5 ? h.x * 0.5 - 0.07 : h.x - 0.065, h.y - 0.065);
	float shade = max(band(rim.x, in_.x - 0.02, in_.x + 0.002, fPx.x), band(rim.y, in_.y - 0.02, in_.y + 0.002, fPx.y));
	gTip = tip.xy * vec2(0.09, 0.06) + q / h * vec2(tip.z, tip.x) * 0.03;
	gWave = style < 0.5 ? 0.012 : 0.007;
	vec3 inside = vec3(0.022, 0.024, 0.026);
	vec3 light = vec3(0.0);
	float lit = step(d.z, litShare(work)) * uNight + step(d.z, 0.035) * 0.35 * (1.0 - uNight);
	inside = room(q, size, e, lit, light);
	float fold;
	float cloth = curtain(q, h, e, fold);
	vec3 linen = e.z < 0.6 ? vec3(0.5, 0.49, 0.46) : e.z < 0.8 ? vec3(0.47, 0.41, 0.31) : vec3(0.27, 0.29, 0.3);
	inside = mix(inside, linen * fold * (0.4 + 0.6 * sun), cloth);
	// Cloth glows most where the lamp is behind it.
	vec2 off = (q - gLamp.xy) * vec2(0.85, 0.75);
	float hot = 0.16 + 0.62 * exp(-dot(off, off)) * gLamp.z;
	light = mix(light, linen * 1.5 * fold * lampOf(e.z) * lit * hot, cloth * 0.85);
	if (e.y > 0.955 && style < 1.5 && q.x * (e.z - 0.5) > 0.0) {
		// One leaf stands open: a dark gap, and its pane seen from the edge.
		float leaf = band(abs(q.x), h.x * 0.72, h.x * 0.8, fPx.x);
		wood = max(leaf, 1.0 - hole(q, h - 0.05, arch));
		inside = inside * 0.35;
		gTip.x += 0.5 * sign(q.x);
	} else if (e.y > 0.9 && style > 0.5) {
		// Tilted for air: the pane leans in and mirrors the sky.
		gTip.y += 0.1;
		wood = max(wood, band(h.y - q.y, 0.05, 0.13, fPx.y) * step(0.05, q.x * (e.z - 0.5) + 0.05));
	}
	vec3 slats;
	float covered = blind(p, h, arch, d, vKind.x, vKind.y * 255.0, slats);
	fTone = mix(fTone, mix(inside, frame * (1.0 - 0.45 * groove - 0.3 * shade), wood), glass);
	fTone = mix(fTone, slats, covered * open);
	fGlow += light * glass * (1.0 - wood) * 1.5 * (1.0 - covered * 0.94);
	fGlass = max(fGlass, glass * (1.0 - wood)) * (1.0 - covered);
	fSun = mix(fSun, sun * mix(0.12 + 0.88 * cloth, 1.0, max(wood, covered)), glass);
	fRough = mix(fRough, mix(0.04, 0.45, max(wood, covered)), glass);
	fSky = mix(fSky, mix(1.0, 0.72, wood), glass);
}
`;
