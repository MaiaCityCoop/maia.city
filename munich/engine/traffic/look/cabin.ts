// What one sees through the windows of a vehicle. There is no room behind the panes: for each
// point of the glass the ray goes on into a plain box with seats, people and windows on the other
// side, and through those out into the street again.

const SKY = /* glsl */ `
vec3 outside(vec3 at, vec3 way) {
	vec4 seen = street(at, way, 0.03);
	vec3 above = textureLod(envMap, envMapRotation * toCity(way), 1.5).rgb * envMapIntensity;
	return mix(above, seen.rgb, seen.a);
}
/** How far a place is from the line between two others. */
float along(vec2 p, vec2 a, vec2 b) {
	vec2 w = b - a;
	return length(p - a - w * clamp(dot(p - a, w) / dot(w, w), 0.0, 1.0));
}
`;

/** A car: two seats, a bench, the wheel, whoever drives, and light from the far windows. */
const CABIN = /* glsl */ `
/** A front seat and whoever sits in it, seen from the side: "at" is ahead of it and over the head's middle. */
vec3 beside(vec3 seen, vec2 at, vec3 cloth, vec3 dress, float sits, vec3 day) {
	float back = along(at, vec2(-0.02, -0.72), vec2(-0.2, -0.2)) - 0.075;
	back = min(back, length(max(abs(at - vec2(-0.2, -0.02)) - vec2(0.025, 0.06), 0.0)) - 0.03);
	seen = mix(seen, cloth * day * (0.7 + 0.5 * smoothstep(-0.7, 0.0, at.y)), smoothstep(0.015, -0.01, back));
	if (sits < 0.5) return seen;
	float trunk = along(at, vec2(0.05, -0.62), vec2(-0.02, -0.29)) - 0.125;
	trunk = min(trunk, along(at, vec2(0.0, -0.26), vec2(0.22, -0.46)) - 0.045);
	trunk = min(trunk, along(at, vec2(0.22, -0.46), vec2(0.48, -0.36)) - 0.035);
	seen = mix(seen, dress * day * (0.6 + 0.8 * smoothstep(-0.6, -0.2, at.y)), smoothstep(0.012, -0.012, trunk));
	vec2 head = at - vec2(0.02, 0.0);
	float face = min(length(head / vec2(0.088, 0.115)), length((at - vec2(0.0, -0.13)) / vec2(0.05, 0.09)));
	seen = mix(seen, vec3(0.2, 0.125, 0.09) * day, 1.0 - smoothstep(0.92, 1.08, face));
	float hair = (1.0 - smoothstep(1.0, 1.1, length((head - vec2(-0.02, 0.02)) / vec2(0.1, 0.118))))
		* smoothstep(-0.03, 0.02, head.y - head.x * 0.9);
	return mix(seen, vec3(0.03, 0.022, 0.016) * day, hair);
}
vec3 cabin(vec3 at, vec3 way) {
	float head = vText.z, seat = vText.w;
	bool van = head > 1.5;
	float belt = van ? head - 0.42 : head - 0.17, roof = head + 0.33;
	float who = fract(vMove.w * 17.0);
	vec3 day = skyFill() * 0.6 + uLand * 0.17;
	vec3 cloth = who < 0.6 ? vec3(0.035) : who < 0.85 ? vec3(0.09, 0.09, 0.1) : vec3(0.3, 0.25, 0.18);
	vec3 way1 = sign(way) * max(abs(way), 1e-3);
	vec3 far = vec3(sign(way1.x) * 0.72, way1.y > 0.0 ? roof : 0.35, way1.z > 0.0 ? seat + 1.05 : seat - (van ? 0.35 : 1.75));
	vec3 t3 = max((far - at) / way1, 0.0);
	float t = min(t3.x, min(t3.y, t3.z));
	vec3 end = at + way * t;
	vec3 seen = vec3(0.05) * day;
	if (t == t3.y) seen = (way.y > 0.0 ? vec3(0.32) : vec3(0.012)) * day;
	else {
		// Below the belt it is doors and dashboard; above it glass between posts.
		float glass = smoothstep(belt - 0.02, belt + 0.03, end.y) * smoothstep(roof - 0.02, roof - 0.1, end.y);
		if (t == t3.x) glass *= smoothstep(0.04, 0.07, abs(end.z - seat + 0.12)) * smoothstep(0.04, 0.07, abs(end.z - seat + 1.1));
		if (van && t == t3.z && way.z < 0.0) glass = 0.0;
		if (glass > 0.0) seen = mix(cloth * day, outside(end, way) * vec3(0.46, 0.5, 0.47), glass);
	}
	// From the pavement one looks across the seats, from the road ahead along them.
	float across = smoothstep(0.75, 1.1, abs(way.x) / abs(way1.z));
	vec3 ahead1 = seen;
	if (across > 0.0) for (int i = 0; i < 2; i++) {
		float x = sign(way1.x) * (i == 0 ? 0.36 : -0.36), far1 = (x - at.x) / way1.x;
		if (far1 < 0.0 || far1 > t) continue;
		vec3 h = at + way * far1;
		float sits = !lamp(64.0) && (x > 0.0 || who >= 0.66) ? 1.0 : 0.0;
		vec3 dress = x > 0.0 ? vec3(0.04, 0.055, 0.1) : vec3(0.12, 0.1, 0.09);
		seen = beside(seen, vec2(h.z - seat + 0.02, h.y - head), cloth, dress, sits, day);
	}
	vec3 along1 = seen;
	seen = ahead1;
	// From the farthest to the nearest: bench, seats, people, wheel.
	for (int i = 0; i < 4; i++) {
		int k = way.z < 0.0 ? 3 - i : i;
		if (van && k == 0) continue;
		float z = k == 0 ? seat - 0.98 : k == 1 ? seat - 0.05 : k == 2 ? seat + 0.1 : seat + 0.56;
		float ahead = (z - at.z) / way1.z;
		if (ahead < 0.0 || ahead > t) continue;
		vec3 h = at + way * ahead;
		float x = abs(h.x) - 0.36, y = h.y - head;
		if (k < 2) {
			float rest = 1.0 - smoothstep(0.02, 0.045, length(max(abs(vec2(x, y + 0.02)) - vec2(0.09, 0.05), 0.0)));
			float back = 1.0 - smoothstep(0.05, 0.075, length(max(abs(vec2(x, y + 0.5)) - vec2(0.17, 0.33), 0.0)));
			float lit = 0.75 + 0.5 * smoothstep(-0.7, 0.0, y);
			seen = mix(seen, cloth * day * lit, max(rest, back));
		} else if (k == 2 && !lamp(64.0)) {
			// Whoever drives sits on the left; every third has company.
			if (h.x < 0.0 && who < 0.66) continue;
			float round1 = 1.0 - smoothstep(0.9, 1.06, length(vec2(x, y + 0.03) / vec2(0.082, 0.118)));
			float body = 1.0 - smoothstep(0.88, 1.05, length(vec2(x, y + 0.48) / vec2(0.225, 0.33)));
			vec3 dress = h.x > 0.0 ? vec3(0.05, 0.07, 0.12) : vec3(0.13, 0.12, 0.11);
			seen = mix(seen, dress * day, body);
			seen = mix(seen, (y > 0.02 ? vec3(0.04, 0.03, 0.022) : vec3(0.24, 0.15, 0.11)) * day, round1);
		} else if (k == 3 && h.x > 0.0) {
			float rim = abs(length(vec2(x, (h.y - belt + 0.02) * 1.1)) - 0.175);
			seen = mix(seen, vec3(0.012) * day, 1.0 - smoothstep(0.014, 0.026, rim));
		}
	}
	seen = mix(seen, along1, across);
	// The windows behind the front seats are often tinted, and no window is quite clean.
	float dark = !van && at.z < seat - 0.2 && who > 0.45 ? 0.25 : 0.7;
	return seen * dark + uLand * 0.003;
}
`;

/** Behind the windscreen of a bus or a tram: the desk, whoever drives, and the wall at their back. */
const CAB = /* glsl */ `
/** Shoulders, arms on the desk, a collar, and a face in the shade of the roof. */
vec3 driver(vec3 seen, vec2 p, vec3 day) {
	float seat = 1.0 - smoothstep(0.03, 0.06, length(max(abs(p - vec2(0.0, 1.28)) - vec2(0.17, 0.36), 0.0)));
	seen = mix(seen, vec3(0.018) * day, seat);
	float trunk = length(max(abs(p - vec2(0.0, 1.14)) - vec2(0.12 - 0.05 * smoothstep(1.2, 1.4, p.y), 0.26), 0.0));
	float arm = along(vec2(abs(p.x), p.y), vec2(0.2, 1.34), vec2(0.27, 1.06));
	arm = min(arm, along(vec2(abs(p.x), p.y), vec2(0.27, 1.06), vec2(0.14, 0.98)) + 0.01);
	vec3 cloth = vec3(0.035, 0.05, 0.095) * (0.65 + 0.9 * smoothstep(1.0, 1.45, p.y)) * (0.8 + 1.6 * p.x);
	seen = mix(seen, cloth * day, 1.0 - smoothstep(0.085, 0.105, trunk));
	seen = mix(seen, cloth * day * 1.35, 1.0 - smoothstep(0.045, 0.06, arm));
	float collar = smoothstep(0.012, 0.0, abs(p.x) - (p.y - 1.32) * 0.35) * smoothstep(1.32, 1.34, p.y) * smoothstep(1.49, 1.47, p.y);
	seen = mix(seen, vec3(0.42) * day, collar);
	vec2 head = p - vec2(0.0, 1.6);
	float neck = length(max(abs(p - vec2(0.0, 1.48)) - vec2(0.025, 0.05), 0.0));
	float round1 = length(head / vec2(0.074 + 0.012 * smoothstep(-0.08, 0.02, head.y), 0.113));
	vec3 skin = vec3(0.3, 0.19, 0.14) * (0.45 + 0.75 * smoothstep(-0.07, 0.07, head.x));
	// Brows and eyes, the nose, the mouth: hardly more than shade, but a face without them is an egg.
	skin *= 1.0 - 0.55 * exp(-pow((head.y - 0.012) / 0.013, 2.0)) * smoothstep(0.066, 0.05, abs(abs(head.x) - 0.03) + 0.02);
	skin *= 1.0 - 0.3 * exp(-pow((head.y + 0.055) / 0.007, 2.0)) * smoothstep(0.03, 0.02, abs(head.x));
	skin *= 1.0 - 0.25 * smoothstep(0.016, 0.0, abs(head.x + 0.008)) * smoothstep(0.03, -0.03, head.y) * step(-0.035, head.y);
	seen = mix(seen, skin * day * 0.7, 1.0 - smoothstep(0.02, 0.03, neck));
	seen = mix(seen, skin * day, 1.0 - smoothstep(0.93, 1.05, round1));
	float hair = (1.0 - smoothstep(1.0, 1.1, length((head - vec2(0.0, 0.014)) / vec2(0.09, 0.116))))
		* smoothstep(0.035, 0.05, head.y + abs(head.x) * abs(head.x) * 9.0);
	return mix(seen, vec3(0.035, 0.026, 0.02) * day, hair);
}
vec3 cab(vec3 at, vec3 way) {
	// The roof keeps the light out: from the street a cab is dark, and what is pale in it stands out.
	vec3 day = skyFill() * 0.42 + uLand * 0.1;
	float own = fract(vMove.w * 23.0);
	// Over the glass there is black foil, and the board with the destination in it.
	float foil = smoothstep(2.44, 2.5, at.y);
	float deep = max(-way.z, 0.15);
	vec3 wall = at + way * (1.75 / deep), sit = at + way * (0.95 / deep), desk = at + way * (0.35 / deep);
	// Behind the seat a wall of tinted glass; after dark the lamps of the saloon run off behind it.
	float door = boxed(wall.xy - vec2(0.0, 1.62), vec2(0.92, 0.5), vec2(0.12))
		* smoothstep(0.03, 0.05, abs(abs(wall.x) - 0.36));
	float up = max(way.y, 1e-3), roof = (2.36 - at.y) / up;
	float strip = smoothstep(0.13, 0.05, abs(abs(at.x + way.x * roof) - 0.5)) * smoothstep(14.0, 4.0, roof);
	vec3 seen = mix(vec3(0.05), vec3(0.09), door * smoothstep(1.2, 2.3, wall.y)) * day;
	float lit = 0.008 + 0.03 * smoothstep(1.0, 2.1, wall.y) + 0.22 * strip;
	seen += vec3(1.0, 0.9, 0.74) * uNight * door * lit * (lamp(32.0) ? 1.0 : 0.0);
	seen = mix(seen, vec3(0.1) * day, smoothstep(2.3, 2.36, wall.y));
	float side = vText.z > 0.0 ? vText.z : 0.12;
	seen = driver(seen, sit.xy - vec2(side, 0.2), day + uNight * 0.012);
	// The desk, a screen on it that glows a little, and the card with the number of the round.
	seen = mix(seen, vec3(0.014) * day, smoothstep(1.17, 1.14, desk.y + 0.05 * abs(desk.x)));
	float screen = boxed(desk.xy - vec2(side - 0.34, 1.2), vec2(0.11, 0.075), vec2(0.006));
	seen = mix(seen, vec3(0.012, 0.018, 0.022) * (day + 0.4), screen);
	vec2 card1 = at.xy + way.xy * (0.06 / deep) - vec2(-0.62, 1.24);
	float digits = boxed(vec2(abs(card1.x) - 0.045, card1.y), vec2(0.022, 0.045), vec2(0.004))
		- boxed(vec2(abs(card1.x) - 0.045, abs(card1.y) - 0.02), vec2(0.009, 0.011), vec2(0.003));
	seen = mix(seen, mix(vec3(0.62), vec3(0.03), digits) * day, boxed(card1, vec2(0.1, 0.065), vec2(0.004)));
	// Many drive with the blind half down against the sky.
	vec2 blind = at.xy + way.xy * (0.12 / deep);
	float hem = own < 0.6 ? 1.86 + own * 0.4 : 2.34;
	float cloth = smoothstep(hem, hem + 0.008, blind.y) * smoothstep(0.98, 0.96, abs(blind.x - 0.03));
	vec3 fabric = vec3(0.36, 0.35, 0.32) * (0.9 + 0.1 * sin(blind.y * 95.0)) * smoothstep(hem - 0.02, hem + 0.02, blind.y);
	seen = mix(seen, fabric * day * (blind.y < hem + 0.025 ? 0.5 : 1.0), cloth);
	return mix(seen * 0.85, vec3(0.004) * day, foil) + uLand * 0.002;
}
`;

/** A bus or a tram: rows of seats on both sides, people sitting and standing, lamps above. */
const SALOON = /* glsl */ `
/** Somebody seen from the side: shoulders, head, hair. "at" is metres from under their feet. */
vec3 somebody(vec3 seen, vec2 at, float high, float own, vec3 light) {
	vec3 dress = own < 0.25 ? vec3(0.03, 0.035, 0.05) : own < 0.4 ? vec3(0.3, 0.28, 0.25)
		: own < 0.5 ? vec3(0.22, 0.05, 0.04) : own < 0.7 ? vec3(0.09, 0.13, 0.2) : vec3(0.1, 0.1, 0.09);
	float size = 0.92 + 0.16 * fract(own * 31.0);
	at /= size;
	float trunk = length(max(abs(at - vec2(0.0, high - 0.52)) - vec2(0.1, 0.17), 0.0));
	float neck = length(max(abs(at - vec2(0.0, high - 0.2)) - vec2(0.035, 0.06), 0.0));
	vec2 head = at - vec2(0.012, high - 0.06);
	float skull = length(head / vec2(0.088, 0.118));
	seen = mix(seen, dress * light * (0.7 + 0.5 * smoothstep(high - 0.8, high - 0.3, at.y)), 1.0 - smoothstep(0.1, 0.14, trunk));
	seen = mix(seen, vec3(0.32, 0.2, 0.15) * light, 1.0 - smoothstep(0.02, 0.035, neck));
	seen = mix(seen, vec3(0.42, 0.275, 0.2) * light, 1.0 - smoothstep(0.94, 1.06, skull));
	vec3 hair = fract(own * 17.0) < 0.3 ? vec3(0.22, 0.15, 0.08) : fract(own * 17.0) < 0.45 ? vec3(0.3) : vec3(0.03, 0.022, 0.016);
	float cap = (1.0 - smoothstep(0.98, 1.1, length((head - vec2(-0.018, 0.018)) / vec2(0.098, 0.118))))
		* smoothstep(-0.03, 0.02, head.y - head.x * 0.9);
	return mix(seen, hair * light, cap);
}
vec3 saloon(vec3 at, vec3 way) {
	if (vPaper.x > 0.5) return cab(at, way);
	vec3 day = skyFill() * 0.7 + uLand * 0.2;
	vec3 lamps = vec3(1.0, 0.9, 0.74) * (lamp(32.0) ? uNight * 1.05 : 0.0);
	vec3 way1 = sign(way) * max(abs(way), 1e-3);
	float near = at.x > 0.0 ? 1.0 : -1.0;
	vec3 far = vec3(sign(way1.x) * 1.06, way1.y > 0.0 ? 2.36 : 0.36, at.z + sign(way1.z) * 9.0);
	vec3 t3 = max((far - at) / way1, 0.0);
	float t = min(t3.x, min(t3.y, t3.z));
	vec3 end = at + way * t;
	// Far down the aisle seats, windows and people run together.
	vec3 seen = mix(vec3(0.05), vec3(0.2), smoothstep(1.0, 2.2, end.y)) * (day + lamps);
	if (t == t3.y && way.y > 0.0) {
		float strip = smoothstep(0.1, 0.06, abs(abs(end.x) - 0.5));
		seen = vec3(0.45) * (day * 0.6 + lamps * 1.3) + strip * vec3(1.0, 0.94, 0.84) * uNight * step(0.01, lamps.r) * 1.5;
	} else if (t == t3.x) {
		float glass = smoothstep(0.98, 1.02, end.y) * smoothstep(2.3, 2.26, end.y)
			* smoothstep(0.03, 0.05, abs(fract(end.z / 1.36 + 0.5) - 0.5) * 1.36);
		seen = mix(vec3(0.3) * (day * 0.7 + lamps), outside(end, way) * 0.66, glass);
	}
	for (int i = 0; i < 3; i++) {
		// The farthest row first, then the aisle, then the row behind this very window.
		float x = near * (i == 0 ? -0.72 : i == 1 ? 0.0 : 0.72);
		float ahead = (x - at.x) / way1.x;
		if (ahead < 0.0 || ahead > t || ahead > 5.0) continue;
		vec3 h = at + way * ahead, was = seen;
		float row = floor(h.z / 0.86), own = cityHash(vec2(row, float(i) * near + floor(vMove.w * 90.0)));
		vec2 p = vec2((fract(h.z / 0.86) - 0.5) * 0.86, h.y);
		vec3 light = day * (i == 2 ? 1.0 : 0.6) + lamps * (0.45 + 0.4 * smoothstep(1.0, 2.0, p.y));
		if (i == 1) {
			float pole = smoothstep(0.022, 0.014, abs((fract(h.z / 2.72) - 0.5) * 2.72));
			seen = mix(seen, vec3(0.4, 0.29, 0.04) * light, pole);
			if (own < 0.24) seen = somebody(seen, p + vec2(own - 0.12, 0.0), 2.02, fract(own * 13.0), light);
		} else {
			if (own < 0.46) seen = somebody(seen, p - vec2(0.02, 0.0), 1.6, fract(own * 13.0), light);
			vec2 q = p + vec2(0.25, -0.98);
			float back = 1.0 - smoothstep(0.03, 0.05, length(max(abs(q) - vec2(0.03, 0.36), 0.0)));
			seen = mix(seen, vec3(0.014, 0.026, 0.065) * light, back);
		}
		// Seen at a slant such flat figures would grow long; they fade into the crowd instead.
		seen = mix(was, seen, smoothstep(0.12, 0.45, abs(way.x)));
	}
	return seen * 0.78 + uLand * 0.005;
}
`;

export const INSIDE_VIEWS = SKY + CABIN + CAB + SALOON;
