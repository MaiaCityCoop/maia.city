// Glass and sun in a room. The same few lines of code say where a window is open, for the panes one
// sees, for the patch the sun throws on the floor and for the shaft it draws in the dust; so the
// three always fit together. Lengths are metres in the room's own frame.

/** Windows the sun can shine through at one time. */
export const MOST = 28;
export const PILLARS = 40;

export const SHAPE = /* glsl */ `
/** Metres from a point of a wall to the edge of an opening, positive inside it. */
float insideOf(vec2 at, vec2 size, float head) {
	float side = size.x * 0.5 - abs(at.x);
	if (head < 0.5) return min(side, min(at.y, size.y - at.y));
	float spring = head < 1.5 ? size.y - size.x * 0.5 : size.y - size.x * 0.866;
	float arch = head < 1.5
		? size.x * 0.5 - length(vec2(at.x, at.y - spring))
		: size.x - length(vec2(abs(at.x) + size.x * 0.5, at.y - spring));
	return min(at.y > spring ? arch : side, at.y);
}
float glassHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** 1 between lines "every" metres apart, 0 on them; what is too fine to see becomes its mean. */
float between(float at, float every, float thick, float blur) {
	float d = abs(fract(at / every + 0.5) - 0.5) * every;
	float w = thick * 0.5, soft = max(blur, 1e-4);
	return mix(smoothstep(w - soft * 0.5, w + soft * 0.5, d), 1.0 - thick / every,
		smoothstep(every * 0.3, every, blur));
}
`;

/** kind: 0 clear, 1 crown, 2 stained. The mean is 1, near enough. */
export const PANES = /* glsl */ `
vec3 glassOf(vec2 at, vec2 size, float kind, float id, float blur) {
	#ifdef ROOM_GLASS
	return roomGlass(at, size, id, blur);
	#else
	if (kind < 0.5) {
		vec2 pane = vec2(0.24, 0.32);
		float tone = 0.88 + 0.24 * glassHash(floor(at / pane) + id * 7.0);
		tone = mix(tone, 1.0, smoothstep(0.1, 0.4, blur));
		return vec3(tone * between(at.x, pane.x, 0.012, blur) * between(at.y, pane.y, 0.012, blur) * 1.09);
	}
	if (kind < 1.5) {
		const float D = 0.12;
		vec2 p = at / D;
		p.x += mod(floor(p.y), 2.0) * 0.5;
		float d = length(fract(p) - 0.5);
		float ring = 0.75 + 0.5 * smoothstep(0.12, 0.42, d) - 0.45 * smoothstep(0.45, 0.5, d);
		float tone = 0.85 + 0.3 * glassHash(floor(p) + id);
		return vec3(mix(ring * tone, 1.0, smoothstep(0.05, 0.16, blur)) * between(at.y, 0.72, 0.03, blur) * 1.04);
	}
	vec2 cell = vec2(0.13, 0.17);
	vec2 p = at / cell;
	p.x += 0.35 * sin(p.y * 1.7 + id);
	float pick = glassHash(floor(p) + id * 13.0);
	vec3 tone = pick < 0.3 ? vec3(0.35, 0.7, 2.6) : pick < 0.55 ? vec3(2.5, 0.35, 0.3)
		: pick < 0.75 ? vec3(1.6, 1.3, 0.35) : pick < 0.88 ? vec3(0.4, 1.7, 0.7) : vec3(1.5, 1.5, 1.3);
	tone *= 0.8 + 0.4 * glassHash(floor(p) - id);
	float lead = between(p.x * cell.x + cell.x * 0.5, cell.x, 0.014, blur)
		* between(p.y * cell.y + cell.y * 0.5, cell.y, 0.014, blur);
	return mix(tone * lead, vec3(0.92), smoothstep(0.06, 0.3, blur));
	#endif
}
/** Upright parts of stone between the lights of one window. */
float mullions(float x, float wide, float lights, float blur) {
	if (lights < 1.5) return 1.0;
	float every = wide / lights;
	return abs(x) > wide * 0.5 - every * 0.5 ? 1.0
		: between(x + wide * 0.5, every, 0.13, blur);
}
`;

export const SUN = /* glsl */ `
uniform int uSunCount, uPillarCount;
/** Per window: foot and head; direction out and width; tint and height; kind, id, lights, veil. */
uniform vec4 uSunWindow[${MOST * 4}];
uniform vec4 uPillar[${PILLARS}];
uniform vec3 uSunWay, uSunLight;
uniform float uDust;
/** Where the way to the sun crosses a window: sideways, up, and metres to there. */
vec3 crossing(vec3 at, vec4 a, vec4 b) {
	vec3 out3 = vec3(b.x, 0.0, b.y);
	float far = dot(a.xyz - at, out3) / dot(uSunWay, out3);
	vec3 q = at + uSunWay * far - a.xyz;
	return vec3(q.x * b.y - q.z * b.x, q.y, far);
}
/** The sun's colour at a point of the room: nothing, or what a window lets through. */
vec3 sunIn(vec3 at) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < uSunCount; i++) {
		vec4 a = uSunWindow[i * 4], b = uSunWindow[i * 4 + 1];
		vec4 c = uSunWindow[i * 4 + 2], d = uSunWindow[i * 4 + 3];
		vec3 q = crossing(at, a, b);
		if (q.z < 0.0) continue;
		// The sun is a disc of half a degree, so an edge blurs with every metre from the window.
		float soft = q.z * 0.0047 + 0.003;
		float open = smoothstep(-soft, soft, insideOf(q.xy, vec2(b.z, c.w), a.w));
		if (open <= 0.0) continue;
		sum += open * c.rgb * (1.0 - d.w) * mullions(q.x, b.z, d.z, soft * 2.0)
			// Old glass is uneven and spreads the light by most of a degree: far off its picture is soft.
			* glassOf(q.xy, vec2(b.z, c.w), d.x, d.y, soft * 2.0 + q.z * 0.014);
	}
	if (dot(sum, vec3(1.0)) <= 0.0) return sum;
	for (int i = 0; i < uPillarCount; i++) {
		vec4 p = uPillar[i];
		vec2 way = uSunWay.xz, to = p.xy - at.xz;
		float along = dot(to, way) / dot(way, way);
		if (along <= 0.0 || at.y + uSunWay.y * along > p.w) continue;
		float past = length(to - way * along) - p.z;
		// A point on the pillar itself is lit or not by its own turning.
		if (length(to) < p.z + 0.12) continue;
		float soft = along * 0.0047 + 0.003;
		sum *= smoothstep(-soft, soft, past);
	}
	return sum;
}
/** Sunlight caught by the dust between the eye and a point: one slanted box of light per window. */
vec3 shafts(vec3 eye, vec3 to) {
	vec3 sum = vec3(0.0);
	float far = distance(eye, to);
	for (int i = 0; i < uSunCount; i++) {
		vec4 a = uSunWindow[i * 4], b = uSunWindow[i * 4 + 1], c = uSunWindow[i * 4 + 2];
		vec3 p = crossing(eye, a, b), q = crossing(to, a, b);
		vec3 step3 = q - p;
		step3 = mix(vec3(1e-5), step3, step(1e-5, abs(step3)));
		vec3 low = (vec3(-b.z * 0.5, 0.0, 0.0) - p) / step3;
		vec3 high = (vec3(b.z * 0.5, c.w, 1e4) - p) / step3;
		vec3 near3 = min(low, high), far3 = max(low, high);
		float from = max(max(near3.x, near3.y), max(near3.z, 0.0));
		float until = min(min(far3.x, far3.y), min(far3.z, 1.0));
		if (until > from) sum += (until - from) * far * c.rgb;
	}
	float facing = dot((to - eye) / max(far, 1e-3), uSunWay);
	// Dust throws most light onwards: a shaft shines when one looks towards its window.
	float phase = 0.0796 * 0.64 / pow(1.36 - 1.2 * facing, 1.5) + 0.03;
	return sum * uSunLight * uDust * phase;
}
`;
