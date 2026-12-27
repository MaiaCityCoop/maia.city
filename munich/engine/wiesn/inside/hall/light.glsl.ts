// The light in a hall, worked out for every point and no lamp in the scene: by day the cloth of the
// ceiling glows and the doors let the street's light in; in the evening hundreds of bulbs, whose
// light lies in a small map made once (map.ts). Everything is told in the hall's own metres, see
// inside/measure.ts. Whatever stands in a hall reads it, its guests as well: see light.ts.
export const HALL_LIGHT = /* glsl */ `
uniform mat4 uToHall;
/** Half its width, half the nave, the edge of the balcony, how deep it is. */
uniform vec4 uHall;
/** Ridge, eaves, the lowest the ceiling hangs in the nave, and half the canvas's width. */
uniform vec4 uTop;
/** The bandstand: z, radius, height; and metres from rib to rib. */
uniform vec4 uBand;
/** The small doors: how far from the middle, half as wide, how high; and where the kitchens begin. */
uniform vec4 uDoors;
uniform vec3 uCloth;
uniform vec3 uWarm;
/** Towards the sun, and how much of it comes in through the doors. */
uniform vec3 uSunHall;
uniform float uSunIn;
/** How bright the day is on the cloth, the lamps, and what an eye makes of one unit of light. */
uniform float uHallDay, uHallLamps, uHallGain, uHallHaze, uHallTime;
/** How full the hall is: so many heads and coats keep the day off everything below them. */
uniform float uHallFull;
uniform sampler2D tHall;

/** The four things the map knows: shade of tables, tread of feet, spilt beer, light of lamps. */
vec4 hallMap(vec3 p) {
	bool high = p.y > 2.75 && (abs(p.x) > uHall.z - 0.3 || p.z < uDoors.w + 0.3);
	float u = clamp((p.x + uHall.x) / (2.0 * uHall.x), 0.004, 0.996) * 0.5;
	return texture2D(tHall, vec2(high ? u + 0.5 : u, clamp(-p.z / uHall.w, 0.004, 0.996)));
}
float hallCeiling(float x) {
	float u = abs(x), n = uHall.y, w = uTop.w;
	float y = u < n * 0.45 ? mix(uTop.x, uTop.x - 1.35, u / (n * 0.45))
		: u < n ? mix(uTop.x - 1.35, uTop.x - 4.1, (u / n - 0.45) / 0.55)
		: u < w * 0.76 ? mix(uTop.x - 5.1, uTop.y + 1.15, (u - n) / (w * 0.76 - n))
		: mix(uTop.y + 1.15, uTop.y, (u / w - 0.76) / 0.24);
	return min(y, uTop.z);
}
float hallSine(float far, float high) { return far / length(vec2(far, max(high, 0.05))); }
/** Light of the open doors at a point, for something that looks along n. */
float hallDoor(vec3 p, vec3 n, float x, float wide, float high) {
	vec3 to = vec3(x, high * 0.55, -4.0) - p;
	float far = dot(to, to), area = wide * high;
	to /= sqrt(far);
	float out_ = max(to.z, 0.0);
	return area * out_ * max(dot(n, to) * 0.85 + 0.15, 0.0) / (3.1416 * far + area);
}
/** Where the sun itself falls through a door onto the boards: 1 there, 0 elsewhere. */
float hallSunny(vec3 p) {
	if (uSunHall.z < 0.05 || uSunIn < 0.002 || p.z < -34.0) return 0.0;
	vec3 at = p + uSunHall * (-p.z / uSunHall.z);
	vec3 wall = p + uSunHall * ((-4.6 - p.z) / uSunHall.z);
	float lit = 0.0;
	for (int k = -1; k <= 1; k++) {
		float wide = k == 0 ? 3.2 : uDoors.y, high = k == 0 ? 4.7 : uDoors.z;
		float x = float(k) * uDoors.x;
		float soft = 0.03 + 0.006 * length(at - p);
		vec2 a = vec2(abs(at.x - x) - wide, at.y - high + 0.35 * wide * pow(abs(at.x - x) / wide, 2.0));
		vec2 b = p.z < -4.6 ? vec2(abs(wall.x - x) - wide, wall.y - high) : vec2(-1.0);
		float in_ = max(max(a.x, a.y), max(b.x, b.y));
		lit += smoothstep(soft, -soft, in_);
	}
	return min(lit, 1.0);
}
/** Light that arrives at p on something that looks along n: the brightness of white paint there. */
vec3 hallShine(vec3 p, vec3 n) {
	bool high = p.y > 2.9 && abs(p.x) > uHall.z - 0.2;
	float side = high ? uHall.x : uHall.z;
	float over = max(8.6 - p.y, 0.6), slab = 2.8 - p.y;
	float right = hallSine(side - p.x, side > p.x ? over : slab);
	float left = hallSine(side + p.x, side > -p.x ? over : slab);
	float front = hallSine(max(-4.4 - p.z, 0.02), over);
	float back = hallSine(max(p.z + uHall.w, 0.02), p.z < uDoors.w && p.y < 2.9 ? slab : over);
	float open_ = max(right + left, 0.02) * 0.5 * (front + back) * 0.5;
	vec3 from = normalize(vec3(right - left, 1.1, (front - back) * 0.7));
	float faces = 0.5 + 0.5 * dot(n, from);
	// The cloth is what lights the hall, so nothing below it is brighter than the cloth.
	vec3 day = uCloth * uHallDay * open_ * 0.6 * (0.12 + 0.88 * faces * faces + 0.2 * faces * (1.0 - faces));
	float among = uHallFull * smoothstep(2.5, 1.0, p.y - (high ? 3.06 : 0.06));
	day *= 1.0 - 0.5 * among;
	float doors = hallDoor(p, n, 0.0, 6.4, 4.7) + hallDoor(p, n, uDoors.x, 2.0 * uDoors.y, uDoors.z)
		+ hallDoor(p, n, -uDoors.x, 2.0 * uDoors.y, uDoors.z);
	day += vec3(0.86, 0.95, 1.06) * uHallDay * 4.2 * doors * (1.0 - 0.35 * among);
	day += vec3(1.0, 0.88, 0.72) * uSunIn * hallSunny(p) * max(dot(n, uSunHall), 0.0);
	float map = max(hallMap(p + n * vec3(0.9, 0.0, 0.9)).a, 0.24);
	float up = 0.5 + 0.5 * n.y;
	vec3 lamps = uWarm * uHallLamps * map * map * (0.3 + 0.7 * up);
	// Boards, tables and faces throw some of it back up.
	vec3 back_ = (day * 0.5 + uWarm * uHallLamps * map * map * 0.42 + uCloth * uHallDay * open_ * 0.25)
		* vec3(0.62, 0.46, 0.32) * (1.0 - up);
	return day + lamps + back_;
}
/** What a smooth thing at p mirrors in the direction r; rough blurs it, 0 to 1. */
vec3 hallMirror(vec3 p, vec3 r, float rough) {
	vec3 low = vec3(0.13, 0.085, 0.05) * (uCloth * uHallDay * 0.7 + uWarm * uHallLamps * 0.5);
	bool under_ = abs(p.x) > uHall.z && p.y < 2.8;
	float top = under_ ? 2.6 : hallCeiling(p.x * 0.6);
	float rise = max(r.y, 0.03);
	vec3 at = p + r * (top - p.y) / rise;
	float seen = smoothstep(-0.05 - rough, 0.16 + rough, r.y);
	bool beyond = under_ && abs(at.x) < uHall.z;
	vec3 cloth = under_ && !beyond ? low : uCloth * uHallDay * 0.9 + uWarm * uHallLamps * 0.2;
	// Ribs are dark bars across the glowing cloth, and bulbs hang along them.
	float bay = uBand.w;
	float away = abs(fract(at.z / bay + 0.5) - 0.5) * bay;
	float far = length(at - p);
	float soft = 0.06 + far * (0.02 + rough * 0.7);
	cloth *= 1.0 - 0.55 * (1.0 - smoothstep(0.12, 0.2 + soft, away)) / (1.0 + soft * 2.0);
	float apart = 0.55;
	vec2 bulb = vec2((fract(at.x / apart) - 0.5) * apart, away);
	float disc = exp(-dot(bulb, bulb) / (soft * soft * 0.5 + 0.0016)) * min(1.0, 0.0035 / (soft * soft));
	vec3 col = mix(low, cloth, seen);
	col += uWarm * uHallLamps * disc * 17.0 * seen;
	// The doors.
	if (r.z > 0.02) {
		vec3 door = p + r * ((-3.0 - p.z) / r.z);
		float edge = 0.1 + rough * length(door - p) * 0.4;
		float in_ = smoothstep(edge, -edge, abs(door.x) - 3.2) * smoothstep(edge, -edge, abs(door.y - 2.3) - 2.3);
		col += vec3(0.9, 0.97, 1.06) * uHallDay * 3.0 * in_ / (1.0 + rough * 4.0);
	}
	return col;
}
/** Breath, dust and the smoke of the grill between the eye and p: mixed over the finished colour. */
vec3 hallHazed(vec3 colour, vec3 p, vec3 eye) {
	vec3 way = p - eye;
	float far = length(way);
	// Seen from the street only the part of the way that lies inside counts.
	if (eye.z > 0.0 && way.z < -0.001) far *= clamp(1.0 - eye.z / -way.z, 0.0, 1.0);
	float thick = 1.0 - exp(-far * uHallHaze);
	vec3 air = uCloth * uHallDay * 0.2 + uWarm * uHallLamps * 0.13;
	// Towards the doors the air itself is bright.
	air += vec3(0.8, 0.9, 1.0) * uHallDay * 0.3 * pow(max(way.z / max(length(way), 0.01), 0.0), 6.0);
	return mix(colour, air, thick);
}
`;
