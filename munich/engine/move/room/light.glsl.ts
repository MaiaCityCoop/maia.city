// The light in a tram or a bus, worked out for every point of the room. The windows on both sides
// are two long bands that shine as bright as what stands outside, the lamps two thin ones under the
// ceiling; of such bands one knows exactly how much light they throw on a face. The sun falls in
// where its ray passes through a pane, if the street's own shadow lets it get there. Places are
// told in the body's frame: left, up, ahead.
import { FIGURE } from './oneself.glsl';
import { LAMP } from './shell';

export const ROOM = /* glsl */ `
/** The lining's distance from the middle, sills and tops of the windows, the ceiling. */
uniform vec4 uRoom;
/** The floor, the two ends of the room, and how far the doors are open. */
uniform vec4 uSpan;
/** Metres ahead of the middle where the doors on the right are; 99 for none. */
uniform vec3 uDoorAt;
/** What stands outside on the left and on the right: above the horizon, and the street below it. */
uniform vec3 uHighL, uHighR, uLowL, uLowR;
/** The light the lamps throw, how bright they look, and what all walls send on together. */
uniform vec3 uLamp, uLampSeen, uSoft;
/** Two rows of lamps, this far from the middle. */
const float ROWS = ${((LAMP.from + LAMP.to) / 2).toFixed(3)};

/** Light over pi from a long band seen between two angles by a face with this normal. */
float bandOn(vec2 n, float a, float b) {
	float at = atan(n.y, n.x);
	a = max(a, at - 1.5708);
	b = min(b, at + 1.5708);
	return b > a ? 0.5 * (n.x * (sin(b) - sin(a)) - n.y * (cos(b) - cos(a))) : 0.0;
}
/** How near a place is to a door: there glass reaches down to the floor. */
float byDoor(float z) {
	vec3 off = abs(uDoorAt - z);
	return smoothstep(1.3, 0.5, min(off.x, min(off.y, off.z)));
}
vec3 windowsOn(vec3 p, vec3 n) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < 2; i++) {
		float s = i == 0 ? 1.0 : -1.0;
		float dx = max(uRoom.x + 0.03 - s * p.x, 0.02);
		float sill = i == 0 ? uRoom.y : mix(uRoom.y, uSpan.x + 0.1, byDoor(p.z));
		float a = atan(sill - p.y, dx), b = atan(uRoom.z - p.y, dx);
		vec2 m = vec2(s * n.x, n.y);
		float turned = abs(n.z) / 6.2832;
		float low = bandOn(m, min(a, 0.0), min(b, 0.0)) + turned * (min(b, 0.0) - min(a, 0.0));
		float high = bandOn(m, max(a, 0.0), max(b, 0.0)) + turned * (max(b, 0.0) - max(a, 0.0));
		sum += (i == 0 ? uHighL : uHighR) * high + (i == 0 ? uLowL : uLowR) * low;
	}
	// Posts take a tenth of it, and the panes another.
	return sum * 0.8;
}
vec3 lampsOn(vec3 p, vec3 n) {
	float sum = 0.0;
	for (int i = 0; i < 2; i++) {
		vec2 to = vec2((i == 0 ? ROWS : -ROWS) - p.x, uRoom.w - p.y);
		float r = max(length(to), 0.09);
		to /= r;
		sum += 0.07 * max(to.y, 0.12) / r * (max(dot(n.xy, to), 0.0) + 0.15 * abs(n.z));
	}
	return uLamp * sum;
}
/** Where the seats stand close, less of it gets down to the floor. */
float crowded(vec3 p, vec3 n) {
	float up = p.y - uSpan.x;
	float seats = smoothstep(0.42, 0.62, abs(p.x)) * (1.0 - byDoor(p.z));
	float shut = mix(0.42, 1.0, smoothstep(0.05, 0.6, up));
	float around = mix(0.72, 1.0, smoothstep(0.0, 0.75, up));
	float under = mix(1.0, 0.55, smoothstep(0.2, 0.9, -n.y) * smoothstep(1.5, 1.2, up));
	return mix(around, shut, seats) * under;
}
/** What a smooth thing in the room mirrors: windows, lamps, the pale ceiling, the dark floor. */
vec3 roomSeen(vec3 p, vec3 way, float rough) {
	vec3 w = mix(vec3(1e-4), way, step(1e-4, abs(way)));
	float s = sign(w.x);
	float tx = max((s * uRoom.x - p.x) / w.x, 0.0);
	float ty = max(((w.y > 0.0 ? uRoom.w : uSpan.x) - p.y) / w.y, 0.0);
	vec3 white = uSoft * 0.8 + uLamp * 0.03;
	float t = min(tx, ty), blur = 0.02 + rough * rough * t * 1.2;
	vec3 at = p + w * t;
	float sill = s > 0.0 ? uRoom.y : mix(uRoom.y, uSpan.x + 0.1, byDoor(at.z));
	vec3 out_ = mix(s > 0.0 ? uLowL : uLowR, s > 0.0 ? uHighL : uHighR, smoothstep(-0.25, 0.25, w.y));
	float pane = smoothstep(sill - blur, sill + blur, at.y) * smoothstep(uRoom.z + blur, uRoom.z - blur, at.y);
	vec3 side = mix(white * mix(0.5, 1.0, smoothstep(uSpan.x, uRoom.y, at.y)), out_, pane);
	float row = smoothstep(0.07 + blur, 0.07 - blur, abs(abs(at.x) - ROWS)) * min(0.07 / blur, 1.0);
	vec3 flat_ = w.y > 0.0 ? white + uLampSeen * row : white * 0.3;
	return mix(side, flat_, smoothstep(-0.05, 0.05, tx - ty));
}
/** Where a ray of the sun came into the room, and whether through a pane: w is 0 behind a wall. */
vec4 sunIn(vec3 p, vec3 sun) {
	float s = sign(sun.x), t = (s * (uRoom.x + 0.03) - p.x) / (abs(sun.x) < 1e-4 ? 1e-4 : sun.x);
	vec3 at = p + sun * max(t, 0.0);
	float door = s < 0.0 ? byDoor(at.z) : 0.0;
	float sill = door > 0.6 ? uSpan.x + 0.14 : uRoom.y + 0.02;
	float soft = 0.006 + 0.005 * t;
	float through = smoothstep(sill - soft, sill + soft, at.y) * smoothstep(uRoom.z + soft, uRoom.z - soft, at.y);
	return vec4(at, through * step(0.0, t));
}
`;

/**
 * What stands in the glass of a window. By day hardly anything: the street is a hundred times
 * brighter than the room. Before a dark street the whole room does, and oneself in it. `dark` is
 * how much of the night there is, 0 to 1.
 */
export const ACROSS = /* glsl */ `
${FIGURE}
vec3 acrossSeen(vec3 p, vec3 way, vec3 me, float dark) {
	vec3 seen = roomSeen(p, way, 0.3);
	float s = sign(p.x), up = uSpan.x;
	// At noon the lamps are no brighter than the clouds before which they would stand.
	vec3 plain = uSoft * 0.8 + uLamp * 0.03;
	seen = mix(min(seen, plain) * 0.4, seen, dark);
	if (way.x * s > -1e-3 || dark <= 0.0) return seen;
	vec3 soft = uSoft * 1.1 + uLamp * 0.035;
	float slant = abs(way.z / way.x);
	// The far side: between its black panes stand the posts of the lining.
	vec3 wall = p + way * ((-s * uRoom.x - p.x) / way.x);
	float post = smoothstep(0.1, 0.05, abs(fract(wall.z / 1.72) - 0.5) * 1.72) * 0.7;
	if (wall.y > uRoom.y && wall.y < uRoom.z) seen = mix(seen, plain * 0.8, post * dark);
	for (int i = 0; i < 2; i++) {
		// The seats on the other side, then the row one sits in: backs of cloth or of plain shell.
		float x = i == 0 ? -s * (uRoom.x - 0.42) : s * (uRoom.x - 0.5);
		float t = (x - p.x) / way.x;
		vec3 at = p + way * t;
		float row = abs(fract(at.z / 0.86) - 0.5) * 0.86, high = at.y - up;
		float half_ = 0.06 + 0.3 * slant;
		float top = 1.15 - 0.05 * smoothstep(half_ - 0.09, half_, row);
		float seat = smoothstep(0.02, -0.02, high - top) * step(0.4, high) * smoothstep(0.02, -0.02, row - half_) * step(byDoor(at.z), 0.4);
		vec3 cloth = soft * (way.z > 0.0 ? vec3(0.075, 0.085, 0.095) : vec3(0.03, 0.06, 0.16)) * (0.5 + 0.5 * smoothstep(0.4, 1.1, high));
		seen = mix(seen, cloth, seat * dark);
		// The poles at their corners.
		vec3 by = p + way * ((x - s * (i == 0 ? -0.62 : 0.46)) - p.x) / way.x;
		float thick = 0.019 * sqrt(1.0 + slant * slant);
		// Along the car they would stand like a comb; there the panes before them blur them away.
		float pole = smoothstep(thick + 0.02, thick - 0.02, abs(fract(by.z / 3.44) - 0.5) * 3.44) * step(0.4, by.y - up);
		seen = mix(seen, soft * vec3(0.5, 0.31, 0.06) * 0.5, pole * dark * 0.6 * smoothstep(1.8, 0.7, slant));
	}
	// Oneself, dim against the lit lining.
	float near = dot(me, way);
	if (near > 0.1) {
		vec3 past = way * near - me;
		vec2 on = vec2(length(past.xz) * sign(past.z + 1e-4), past.y);
		vec4 who = figure(on, 0.16, vec3(0.33, 0.22, 0.16), vec3(0.04, 0.03, 0.022), vec3(0.055, 0.06, 0.075));
		seen = mix(seen, soft * who.rgb, who.a * dark);
	}
	return seen;
}
`;

/** The faces of the stuff in stuff.ts: flecks, weave, dents, dirt where shoes and hands get to. */
export const FACES = /* glsl */ `
float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
}
vec3 floorOf(vec3 colour, vec2 p, inout float rough) {
	float fine = fwidth(p.x) + fwidth(p.y);
	vec3 seen = colour;
	// Chips of three sizes in the covering: pale, dark, and one in ten blue.
	for (int i = 0; i < 2; i++) {
		float size = i == 0 ? 95.0 : 210.0;
		vec2 cell = floor(p * size), in_ = fract(p * size) - 0.5;
		float own = dice(cell + float(i) * 19.0);
		float chip = smoothstep(0.5, 0.3, length(in_ + 0.25 * (vec2(dice(cell + 3.0), dice(cell + 8.0)) - 0.5)));
		vec3 hue = own > 0.93 ? vec3(0.5, 0.52, 0.53) : own > 0.87 ? vec3(0.05, 0.11, 0.24) : vec3(0.035);
		seen = mix(seen, hue, chip * step(0.72, own) * 0.75 * (1.0 - smoothstep(0.5, 1.7, fine * size)));
	}
	// The way everybody goes is dull and grey, and rain leaves its rims.
	float worn = smoothstep(0.62, 0.15, abs(p.x)) * (0.6 + 0.4 * cloud(p * 2.3));
	float grime = cloud(p * vec2(5.0, 3.0)) * 0.6 + cloud(p * 17.0) * 0.4;
	seen = mix(seen, vec3(0.16, 0.155, 0.145), 0.28 * worn);
	seen *= 0.8 + 0.34 * grime;
	rough = 0.34 + 0.26 * worn + 0.16 * grime;
	return seen;
}
vec3 clothOf(vec3 colour, vec3 p, vec3 n, inout float rough) {
	vec2 on = abs(n.y) > 0.6 ? p.xz : abs(n.z) > 0.5 ? p.xy : p.zy;
	float fine = fwidth(on.x) + fwidth(on.y);
	vec3 seen = colour;
	// Small slanted lozenges in lighter blues, some white, a few yellow, strewn over dark blue.
	vec2 g = mat2(0.7071, 0.7071, -0.7071, 0.7071) * on * 27.0;
	vec2 cell = floor(g), in_ = abs(fract(g) - 0.5);
	float own = dice(cell);
	float size = 0.13 + 0.24 * fract(own * 7.0);
	float mark = smoothstep(size + 0.05, size, max(in_.x, in_.y)) * step(0.34, own);
	vec3 hue = own > 0.94 ? vec3(0.62, 0.45, 0.08) : own > 0.8 ? vec3(0.42, 0.52, 0.62)
		: own > 0.58 ? vec3(0.09, 0.24, 0.56) : vec3(0.02, 0.045, 0.15);
	seen = mix(seen, hue, mark * (1.0 - smoothstep(0.3, 1.4, fine * 27.0)) * 0.85);
	// The nap: threads close by, and the shine of a thousand trousers where one sits.
	float thread = dice(floor(on * 520.0)) - 0.5;
	seen *= 1.0 + 0.45 * thread * (1.0 - smoothstep(0.2, 0.9, fine * 520.0));
	seen *= 0.86 + 0.26 * cloud(on * 9.0);
	rough = 0.96;
	return seen;
}
vec3 panelOf(vec3 colour, vec3 p, vec3 n, inout float rough) {
	vec2 on = abs(n.x) > 0.6 ? p.zy : abs(n.y) > 0.6 ? p.xz : p.xy;
	float up = p.y - uSpan.x;
	// Shoes and bags leave black streaks low on the wall, hands a grey shine at the height of hips.
	float scuff = smoothstep(0.7, 0.97, cloud(vec2(on.x * 9.0, on.y * 60.0))) * smoothstep(0.55, 0.1, up);
	float dust = smoothstep(0.3, 0.0, up) * (0.4 + 0.6 * cloud(on * 6.0));
	float hands = smoothstep(0.5, 0.9, cloud(on * vec2(2.2, 3.0))) * smoothstep(0.6, 1.0, up) * smoothstep(2.0, 1.6, up);
	float fine = fwidth(on.x) + fwidth(on.y);
	float grain = (dice(floor(on * 700.0)) - 0.5) * (1.0 - smoothstep(0.2, 0.9, fine * 700.0));
	rough += 0.12 * hands - 0.05 * grain;
	return colour * (1.0 - 0.3 * scuff) * (1.0 - 0.28 * dust) * (1.0 - 0.07 * hands) * (1.0 + 0.05 * grain)
		* (0.97 + 0.05 * cloud(on * 0.9));
}
vec3 faceOf(float kind, vec3 colour, vec3 p, inout vec3 n, inout float rough) {
	if (kind < 0.5) {
		// Paint on poles is rubbed bright where hands hold them.
		float held = cloud(vec2(p.y * 14.0, p.z * 3.0 + p.x * 5.0));
		rough = clamp(rough + 0.12 * (held - 0.5), 0.05, 1.0);
		return colour * (0.92 + 0.14 * held);
	}
	if (kind < 1.5) return floorOf(colour, p.xz, rough);
	if (kind < 2.5) return clothOf(colour, p, n, rough);
	if (kind < 3.5) return panelOf(colour, p, n, rough);
	if (kind < 4.5) {
		// Ribs or studs against slipping, their tops worn down to the bare stuff.
		float fine = fwidth(p.x) * 90.0;
		float rib = abs(fract(p.x * 90.0) - 0.5) * 2.0;
		float near = 1.0 - smoothstep(0.5, 1.4, fine);
		n = normalize(n + vec3((rib - 0.5) * 0.7 * near * sign(fract(p.x * 90.0) - 0.5), 0.0, 0.0));
		float worn = smoothstep(0.45, 0.8, cloud(p.xz * vec2(9.0, 4.0)));
		colour = mix(colour, vec3(0.2, 0.18, 0.15), 0.5 * worn);
		return colour * mix(0.85, 0.6 + 0.5 * rib, near);
	}
	if (kind < 5.5) {
		float dust = cloud(p.zy * vec2(20.0, 3.0));
		return colour * (0.7 + 0.45 * dust) * (0.75 + 0.25 * smoothstep(0.0, 0.8, p.y - uSpan.x));
	}
	if (kind < 6.5) {
		rough += 0.12 * (cloud(p.xy * vec2(180.0, 9.0)) - 0.5);
		return colour;
	}
	return colour * (0.86 + 0.2 * cloud(p.zy * vec2(3.0, 5.0)));
}
`;
