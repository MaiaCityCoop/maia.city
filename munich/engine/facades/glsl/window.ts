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
	return d < 0.6 ? vec3(1.0, 0.56, 0.24) : d < 0.88 ? vec3(1.0, 0.72, 0.42) : vec3(0.82, 0.9, 1.0);
}

/** How many rooms are lit at this hour: homes in the evening, offices until they close. */
float litShare(bool work) {
	float h = uHour < 12.0 ? uHour + 24.0 : uHour;
	float home = 0.5 * (1.0 - smoothstep(21.5, 25.5, h)) + 0.03
		+ 0.3 * smoothstep(29.0, 30.5, h);
	float desk = 0.55 * (1.0 - smoothstep(18.0, 21.0, h)) + 0.06 + 0.4 * smoothstep(30.0, 32.0, h);
	return work ? desk : home;
}

/** Looks through the pane at q into a room; size is its width, floor, ceiling and depth. */
vec3 room(vec2 q, vec4 size, vec3 d, float lit, out vec3 glow) {
	vec2 side = vec2(fRay.x > 0.0 ? size.x : -size.x, fRay.y > 0.0 ? size.z : size.y);
	vec2 t = (side - q) / fRay;
	float z = min(min(abs(t.x), abs(t.y)), size.w);
	vec3 at = vec3(q + fRay * z, z);
	vec3 paint = mix(vec3(0.74, 0.68, 0.58), vec3(0.6, 0.62, 0.62), d.x);
	vec3 tone = paint;
	if (z >= size.w - 1e-3) {
		// A cupboard and a picture on the far wall.
		float high = size.y + mix(0.8, 2.0, d.y);
		tone = mix(tone, vec3(0.28, 0.17, 0.1), step(at.y, high) * step(abs(at.x - d.z + 0.5), 0.7));
		tone = mix(tone, d.zxy * 0.6, step(abs(at.y - size.y - 1.75), 0.28) * step(abs(at.x + d.x - 0.2), 0.36));
	} else if (abs(t.y) < abs(t.x)) tone = fRay.y > 0.0 ? vec3(0.8) : vec3(0.3, 0.2, 0.12);
	vec3 lamp = vec3((d.y - 0.5) * size.x, size.z - 0.6, size.w * 0.45);
	float far = length(at - lamp);
	glow = tone * lampOf(d.z) * lit * (0.25 + 1.6 / (1.0 + far * far * 0.8));
	return tone * 0.32 * exp(-z * 0.55);
}

/** Cloth behind the pane: how much of the room it hides, and how it folds. */
float curtain(vec2 q, vec2 h, vec3 d, out float fold) {
	fold = 0.82 + 0.18 * sin(q.x * 58.0 + d.x * 9.0) * (1.0 - smoothstep(0.02, 0.06, fPx.x));
	if (d.x < 0.42) return 0.93 * smoothstep(-0.015, 0.015, abs(q.x) - h.x * (0.42 + 0.5 * d.y));
	if (d.x < 0.66) return 0.72;
	if (d.x < 0.8) return 0.96 * step(h.y * (1.0 - 1.7 * d.y), q.y);
	return 0.0;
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
	// Wood: a frame, the middle post, a transom above two thirds, thin bars in the old ones.
	float post = style < 1.5 ? band(abs(q.x), -1.0, 0.05, fPx.x) : 0.0;
	float beam = style < 0.5 ? band(abs(q.y - h.y * 0.36), -1.0, 0.045, fPx.y) : 0.0;
	float wood = max(max(1.0 - hole(q, h - 0.065, arch), post), beam);
	if (style < 0.5 && d.y > 0.55)
		wood = max(wood, 0.8 * bars(q.y + h.y, h.y * 0.45, 0.014, fPx.y) * step(q.y, h.y * 0.36));
	float groove = band(abs(abs(q.x) - 0.05), -1.0, 0.008, fPx.x) * step(style, 1.5);
	vec3 inside = vec3(0.022, 0.024, 0.026);
	vec3 light = vec3(0.0);
	float lit = step(d.z, litShare(work)) * uNight;
	vec3 e = dice(d.x * 4096.0, d.y * 4096.0, 7.0);
	inside = room(q, size, e, lit, light);
	float fold;
	float cloth = curtain(q, h, e, fold);
	inside = mix(inside, vec3(0.5, 0.49, 0.46) * fold * (0.35 + 0.65 * sun), cloth);
	light = mix(light, vec3(0.8, 0.78, 0.7) * fold * lampOf(e.z) * lit * 0.62, cloth * 0.85);
	fTone = mix(fTone, mix(inside, frame * (1.0 - 0.45 * groove), wood), glass);
	fGlow += light * glass * (1.0 - wood) * 1.5;
	fGlass = max(fGlass, glass * (1.0 - wood));
	fSun = mix(fSun, sun * mix(0.12 + 0.88 * cloth, 1.0, wood), glass);
	fRough = mix(fRough, mix(0.04, 0.45, wood), glass);
	fSky = mix(fSky, mix(1.0, 0.72, wood), glass);
}
`;
