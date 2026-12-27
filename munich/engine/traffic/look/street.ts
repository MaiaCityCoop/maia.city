// What a car's lacquer and windows mirror: the street it stands in. The sky's picture knows no
// houses, so here every reflected ray looks for the row of houses on its side, as far away and as
// high as the real ones stand there, or for the road. The city is not drawn a second time.
import { STUFF } from '../models/shape';

/** Turns directions between the body (left, up, ahead) and the city; vMove.yz is the way ahead. */
export const AXES = /* glsl */ `
vec3 toBody(vec3 w) { return vec3(w.x * vMove.z - w.z * vMove.y, w.y, w.x * vMove.y + w.z * vMove.z); }
vec3 toCity(vec3 b) { return vec3(b.x * vMove.z + b.z * vMove.y, b.y, b.z * vMove.z - b.x * vMove.y); }
`;

export const STREET = /* glsl */ `
uniform vec3 uLand, uFill;
/** What the sky sends down: blue on a clear day, and the grey light under a closed cover. */
vec3 skyFill() {
	const vec3 bright = vec3(0.21, 0.72, 0.07);
	return mix(uFill, uLand, smoothstep(0.6, 1.0, dot(uFill, bright) / max(dot(uLand, bright), 1e-5)));
}
const vec3 LAMPED = vec3(1.0, 0.64, 0.33);
/**
 * The street lamps themselves in the lacquer: hard, very bright points over the middle of the road,
 * each above one of the pools of light that street() lays on it. "wide" is how far the ray spreads.
 */
vec3 lampsIn(vec3 from, vec3 r, float wide) {
	float up = 7.0 - from.y;
	if (uNight < 0.05 || r.y < 0.02 || up < 0.5) return vec3(0.0);
	vec4 sides = vSides.z > 0.0 ? vSides : vec4(9.0, 11.0, 16.0, 15.0);
	float phase = vMove.w * 6.0, hit = from.z + r.z * up / r.y;
	float mid = clamp((sides.x - sides.y) * 0.5, -6.0, 6.0), sum = 0.0;
	float first = floor((hit * 0.22 + phase) / 6.2832);
	for (int i = 0; i < 2; i++) {
		float z = ((first + float(i)) * 6.2832 - phase) / 0.22;
		vec3 to = vec3(mid - from.x, up, z - from.z);
		float far = length(to), size = 0.3 / far + wide;
		float off = length(r - to / far) / size;
		sum += exp(-off * off * 1.6) * min(0.06 / size, 1.0) * smoothstep(120.0, 60.0, far);
	}
	return LAMPED * uNight * 60.0 * sum;
}
/** A box with edges as soft as a pixel. */
float boxed(vec2 at, vec2 half2, vec2 soft) {
	vec2 e = smoothstep(half2 + soft, half2 - soft, abs(at));
	return e.x * e.y;
}
/** Across a street wide enough for them stands another row of cars. */
vec4 parkedOver(vec3 from, vec3 r, float blur, float edge1, vec3 light) {
	float row = max(edge1 * 0.56 - abs(from.x), 0.5) / max(abs(r.x), 1e-3);
	vec3 car = from + r * row;
	if (edge1 < 5.5 || car.y > 1.8 || car.y < 0.0) return vec4(0.0);
	float soft1 = max(blur * row, 0.03) + 0.12, at1 = car.z / 5.4 + vMove.w * 9.0, n = floor(at1);
	float x = (fract(at1) - 0.5) * 5.4;
	float body = boxed(vec2(x, car.y - 0.55), vec2(2.15, 0.36), vec2(soft1));
	float cabin1 = boxed(vec2(x + 0.25, car.y - 1.1), vec2(1.3 - (car.y - 0.9) * 0.8, 0.3), vec2(soft1));
	float kind = cityHash(vec2(n, r.x > 0.0 ? 1.0 : 2.0));
	vec3 hue = kind < 0.35 ? vec3(0.05) : kind < 0.6 ? vec3(0.24) : kind < 0.8 ? vec3(0.16) : vec3(0.04, 0.06, 0.13);
	float shown = max(body, cabin1) * step(0.12, kind) * (1.0 - smoothstep(30.0, 90.0, row));
	return vec4(mix(hue, vec3(0.06, 0.07, 0.08), cabin1 * (1.0 - body)) * light, shown * 0.85);
}
/**
 * The street from a place on the body along a ray, both in the body's own directions. Light, and
 * how much of the sky behind is hidden. "blur" is how wide the ray has grown for each metre.
 */
vec4 houses(vec3 from, vec3 r, float blur) {
	vec4 sides = vSides.z > 0.0 ? vSides : vec4(9.0, 11.0, 16.0, 15.0);
	bool left = r.x > 0.0;
	float wall = max(left ? sides.x - from.x : sides.y + from.x, 0.3) / max(abs(r.x), 1e-3);
	float road = r.y < 0.0 ? max(from.y, 0.02) / -r.y : 1e4;
	vec3 sun = toBody(uSun);
	// Sunlight square to the sun, and what is left in the shade between two rows of houses.
	vec3 beam = max(uLand - skyFill(), 0.0) / max(uSun.y, 0.12);
	vec3 shade = skyFill() * 0.7 + uLand * 0.12;
	// After dark the street lamps light the paving, and that the houses.
	// No more than this: people/lamplight.ts takes whatever is brighter for a white wall.
	vec3 pools = LAMPED * uNight * 0.2;
	float over = sun.x > 0.0 ? sides.z : sides.w;
	float across = sun.x > 0.0 ? sides.x : sides.y;
	float slope = max(uSun.y, 0.02) / max(abs(sun.x), 0.02);
	float edge1 = left ? sides.x : sides.y;
	if (road < wall) {
		vec3 at = from + r * road;
		
		vec3 own = mix(vec3(0.13), vec3(0.23, 0.22, 0.2), smoothstep(0.5, 0.6, abs(at.x) / edge1));
		float lit = smoothstep(-0.4, 0.4, (across - at.x * sign(sun.x)) * slope - over);
		float hidden = 1.0 - smoothstep(60.0, 260.0, road);
		float pool = 0.5 + 0.5 * cos(at.z * 0.22 + vMove.w * 6.0);
		// A wet road is a dull mirror of the sky, and brighter than a dry one.
		vec3 wet = skyFill() * (0.06 + 0.22 * pow(1.0 - min(-r.y, 1.0), 3.0)) * uWet;
		return vec4(own * (shade * 1.35 + beam * uSun.y * lit + pools * (0.4 + pool)) + wet, hidden);
	}
	vec3 at = from + r * wall;
	float tall = left ? sides.z : sides.w;
	float wide = max(blur * wall, 0.02);
	float house = floor((at.z + vMove.w * 60.0) / 15.0) + (left ? 0.0 : 57.0);
	float tint = cityHash(vec2(house, 3.0));
	tall += (cityHash(vec2(house, 5.0)) - 0.5) * 3.0;
	float hides = smoothstep(tall + wide, tall - wide, at.y) * (1.0 - smoothstep(70.0, 260.0, wall));
	if (hides <= 0.0) return vec4(0.0);
	vec3 own = tint < 0.3 ? vec3(0.56, 0.48, 0.32) : tint < 0.55 ? vec3(0.56, 0.54, 0.5)
		: tint < 0.8 ? vec3(0.48, 0.36, 0.26) : vec3(0.38, 0.41, 0.4);
	vec2 cell = vec2(at.z / 2.7, at.y / 3.6);
	// A ray that grazes the row of houses smears its windows far along the wall.
	vec2 soft = vec2(wide / (2.7 * max(abs(r.x), 0.03)), wide / 3.6) + 0.02;
	float pane = boxed(fract(cell) - vec2(0.5, 0.55), vec2(0.2, 0.3), soft);
	pane = mix(pane, 0.24, smoothstep(0.25, 0.6, max(soft.x, soft.y)));
	float shop = smoothstep(3.8 + wide, 3.8 - wide, at.y);
	pane = mix(pane, 0.72, shop);
	float faces = left ? -sun.x : sun.x;
	float line = over - (sides.x + sides.y) * slope;
	float lit = max(faces, 0.0) * smoothstep(line - 0.5 - wide, line + 0.5 + wide, at.y);
	float pool = 0.5 + 0.5 * cos(at.z * 0.22 + vMove.w * 6.0);
	pools *= (0.3 + 0.9 * pool) * (0.25 + 0.75 * exp(-at.y * 0.12));
	vec3 light = mix(own, vec3(0.035), pane) * (shade + beam * lit + pools);
	// After dark: rooms with somebody at home, and the shops.
	float home = step(0.66, cityHash(floor(cell) + house));
	light += uNight * mix(pane * home * vec3(0.5, 0.3, 0.12), vec3(0.34, 0.27, 0.18), shop) * uLamps * 0.2;
	return vec4(light, hides);
}
vec4 street(vec3 from, vec3 r, float blur) {
	vec4 seen = houses(from, r, blur);
	vec4 sides = vSides.z > 0.0 ? vSides : vec4(9.0, 11.0, 16.0, 15.0);
	vec3 light = skyFill() * 0.95 + uLand * 0.2 + LAMPED * uNight * 0.03;
	vec4 cars = parkedOver(from, r, blur, r.x > 0.0 ? sides.x : sides.y, light);
	return vec4(mix(seen.rgb, cars.rgb, cars.a), max(seen.a, cars.a));
}
`;

/** Written after the light that comes in from the sky's picture is known. */
export const MIRRORED = /* glsl */ `
#include <lights_fragment_maps>
#ifdef USE_ENVMAP
{
	vec3 to = normalize(vSeen);
	vec3 flat3 = toBody(transformNormalByInverseViewMatrix(geometryClearcoatNormal, viewMatrix));
	vec3 back = reflect(to, normalize(flat3));
	float bend = clamp(length(fwidth(back)) / max(length(fwidth(vBody)), 1e-4), 0.0, 40.0);
	float grown = length(fwidth(back));
	vec4 seen = street(vBody, back, 0.012 + grown + material.clearcoatRoughness * 0.5);
	clearcoatRadiance = mix(clearcoatRadiance, seen.rgb, seen.a);
	clearcoatRadiance += lampsIn(vBody, back, grown * 0.7 + material.clearcoatRoughness * 0.35);
	if (material.roughness < 0.5) radiance = mix(radiance, seen.rgb, seen.a * (1.0 - material.roughness));
	// Spokes and chrome catch every lamp as a short streak.
	if (material.metalness > 0.6) radiance += lampsIn(vBody, back, grown + material.roughness * 0.25) * 0.5;
	if (stuff == ${STUFF.pane}) totalEmissiveRadiance += saloon(vBody, to) * (1.0 - cityLying);
	// Side windows are tinted, and there it is darker behind them than behind the windscreen.
	if (stuff == ${STUFF.glass} && vText.z > 0.0)
		totalEmissiveRadiance += cabin(vBody, to) * (1.0 - cityLying)
			* mix(0.42, 0.9, smoothstep(0.25, 0.6, abs(normalize(flat3).z)));
}
#endif
`;
