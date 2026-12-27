// What each kind of surface on a vehicle looks like before light falls on it: its colour, the dirt
// of the road, the depth behind lamp glass, the writing, and what shines by itself.
import { STUFF } from '../models/shape';
import { AJAR } from './beside';
import { LINES, PLATES } from './paper';

export const FACES_HEAD = /* glsl */ `
bool lamp(float bit) { return mod(floor(vPaint.w / bit), 2.0) > 0.5; }
vec4 papers = vec4(0.0);
/** How much of the road lies on this spot, 0 to 1. */
float soiled = 0.0;
/** Where lamps shine, and where the thin line of the day light runs. */
float led = 0.55, ledLine = 0.3;
/** Where a door of a tram or a bus stands open: its painted leaves are gone, move/room draws the real ones. */
bool openDoor() {
	if (vText.w < ${AJAR.bus - 1}.0 || vBody.x > -0.8 || vBody.y < 0.325 || vBody.y > 2.36) return false;
	vec3 at = vText.w > ${AJAR.tram - 10}.0 ? vec3(vText.w - ${AJAR.tram}.0, 99.0, 99.0) : vec3(4.825, 0.3, -4.35);
	vec3 off = abs(at - vBody.z);
	return min(off.x, min(off.y, off.z)) < 0.64;
}
/** Whether the real room is seen here: more and more of its side panes as it comes near. */
bool seesIn() {
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	return grain < -vText.z && vPaper.x <= 0.5 && abs(vBody.x) > 0.9;
}
/** The shut end of a tram's body, where the real room goes on through the joint to the next one. */
bool endWall() {
	return vText.z < -0.5 && abs(abs(vBody.z) - 4.36) < 0.03 && abs(vBody.x) < 1.07 && vBody.y > 0.33 && vBody.y < 2.5;
}
/** Spray from the wheels low down, dust on what faces up. Some cars are washed every week. */
float soil() {
	float whose = fract(vMove.w * 13.7);
	float care = mix(0.22, 1.0, whose * whose);
	float cloudy = cityNoise(vBody.zy * vec2(3.1, 6.0) + vMove.w * 50.0) * 0.6
		+ cityNoise(vBody.zy * vec2(17.0, 9.0) + vBody.x * 11.0) * 0.4;
	float low = smoothstep(1.0, 0.18, vBody.y);
	float flat1 = smoothstep(0.55, 1.0, normalize(vUpward).y);
	float all = care * (0.06 + low * low * (0.25 + 0.75 * cloudy) + 0.16 * flat1 * (0.5 + cloudy));
	return clamp(all, 0.0, 0.85) * (1.0 - 0.55 * uWet);
}
/** Behind the glass of a lamp: from a place on it, down into the housing. In metres. */
vec2 behind(float deep, vec2 size) {
	vec3 ray = normalize(vSeen);
	vec2 slant = vec2(ray.x * (vBody.x < 0.0 ? -1.0 : 1.0), ray.y) / max(abs(ray.z), 0.3);
	return (vPaper - 0.5) * size + slant * deep;
}
`;

export const COLOUR = /* glsl */ `
if (openDoor() || endWall()) discard;
int stuff = int(vStuff + 0.5);
if (stuff == ${STUFF.pane} && seesIn()) discard;
vec4 look = uLooks[stuff], shine = uShines[stuff];
bool within = lamp(128.0) && vSides.z <= 0.0;
diffuseColor.rgb = look.rgb;
if (stuff == ${STUFF.paint} || stuff == ${STUFF.shirt}) diffuseColor.rgb = vPaint.rgb;
// What shows through the panes is light, not colour; look/cabin.ts brings it.
// A film of dust lies on them all, thickest where no wiper gets to.
if (stuff == ${STUFF.glass} || stuff == ${STUFF.pane}) {
	float film = fract(vMove.w * 13.7);
	diffuseColor.rgb = vec3(0.004) + vec3(0.024, 0.022, 0.018) * film * film
		* (0.3 + 0.9 * cityNoise(vBody.zy * vec2(2.2, 4.0) + vBody.x * 3.0 + vMove.w * 40.0)) * (1.0 - uWet);
}
// Jeans, black, sand and grey; hair from blond to black, or a helmet.
float whose = vMove.w * 5.0;
if (stuff == ${STUFF.trousers})
	diffuseColor.rgb = whose < 2.0 ? look.rgb : whose < 3.2 ? vec3(0.022) : whose < 4.0 ? vec3(0.26, 0.2, 0.13) : vec3(0.1);
if (stuff == ${STUFF.helmet})
	diffuseColor.rgb = whose < 1.0 ? vec3(0.25, 0.15, 0.06) : whose < 2.6 ? look.rgb : whose < 3.6 ? vec3(0.05, 0.025, 0.012)
		: whose < 4.3 ? vec3(0.5) : vec3(0.02, 0.05, 0.11);
bool lens = vPaper.x + vPaper.y > 0.0;
float nearby = 1.0 - smoothstep(0.02, 0.06, fwidth(vBody.x) + fwidth(vBody.y));
if (stuff == ${STUFF.headlight}) {
	if (lens) {
		// Lenses in a dark housing, and the thin lines of light around them. No two makes the same.
		// A bus and a tram have two plain round ones side by side in a black box.
		bool big = vText.z <= 0.0;
		vec2 m = behind(0.06, vec2(big ? 0.3 : 0.36, 0.11));
		float make = big ? 0.0 : fract(vMove.w * 5.7);
		float r = big ? length(vec2(abs(m.x) - 0.075, m.y)) * 0.85 : length(m - vec2(0.045, 0.004));
		if (make > 0.4) r = min(r, length(m - vec2(-0.055, 0.004)) * (make > 0.75 ? 1.0 : 1.35));
		float glass = smoothstep(0.035, 0.03, r), ring = smoothstep(0.042, 0.037, r) - glass;
		float strip = smoothstep(0.19, 0.15, vPaper.y) * smoothstep(0.06, 0.1, vPaper.y) * step(0.04, vPaper.x)
			+ smoothstep(0.9, 0.93, vPaper.x) * smoothstep(0.985, 0.96, vPaper.x) * step(make, 0.7);
		vec3 own = vec3(0.035 + 0.1 * smoothstep(0.0, 0.05, m.y)) * (0.8 + 0.2 * sin(m.x * 90.0));
		own += 0.16 * smoothstep(0.012, 0.0, abs(m.y + 0.034 + m.x * 0.08));
		own = mix(own, vec3(0.3), ring);
		// A lens shows the sky upside down: a bright rim below, dark above.
		own = mix(own, mix(vec3(0.012), vec3(0.2, 0.23, 0.27), smoothstep(0.004, -0.03, m.y - 0.004)), glass);
		if (big) strip = 0.0;
		own = mix(own, vec3(0.42), clamp(strip, 0.0, 1.0) * 0.8);
		// From further away it is a dark bowl with a small bright middle, and a black edge all around
		// that keeps it apart from the paint.
		vec2 soft = min(fwidth(vPaper), 0.5) + 0.001;
		float wide = clamp(max(soft.x / 0.17, soft.y / 0.36), 0.12, 1.0);
		vec2 spot = big ? vec2((0.25 - abs(vPaper.x - 0.5)) / 0.13, (vPaper.y - 0.5) / 0.36)
			: (vPaper - vec2(0.6, 0.5)) / vec2(0.17, 0.36);
		float core = 1.0 - smoothstep(1.0 - wide, 1.0 + wide, length(spot));
		vec2 rim = smoothstep(vec2(0.0), vec2(0.03, 0.1) + soft, vPaper) * smoothstep(vec2(0.0), vec2(0.03, 0.1) + soft, 1.0 - vPaper);
		diffuseColor.rgb = mix(vec3(0.05) + core * 0.3, own, nearby) * mix(0.04, 1.0, rim.x * rim.y);
		led = mix(core, glass, nearby);
		ledLine = mix(0.1, clamp(strip, 0.0, 1.0), nearby) * rim.y;
		shine.x = 0.35;
	} else diffuseColor.rgb *= 0.6;
}
if (stuff == ${STUFF.taillight} && lens) {
	vec2 m = behind(0.025, vec2(0.32, 0.12));
	float rows = 0.5 + 0.5 * sin(m.x * 330.0);
	vec2 rim = smoothstep(0.0, 0.1, vPaper) * smoothstep(1.0, 0.9, vPaper);
	float strip = smoothstep(0.016, 0.01, abs(m.y - 0.018)) * rim.x;
	diffuseColor.rgb = mix(vec3(0.06, 0.002, 0.003), vec3(0.34, 0.006, 0.008), mix(0.4, strip * 0.75 + rows * 0.2, nearby) * rim.x * rim.y);
	led = mix(0.5, strip + rows * 0.2, nearby);
}
if (stuff == ${STUFF.box}) diffuseColor.rgb = fract(whose) < 0.4 ? look.rgb : fract(whose) < 0.6 ? vec3(0.02, 0.05, 0.12)
	: fract(whose) < 0.8 ? vec3(0.02, 0.09, 0.06) : vec3(0.3);
if (stuff == ${STUFF.plate} || stuff == ${STUFF.display} || stuff == ${STUFF.number} || stuff == ${STUFF.sign}) {
	vec2 cell = stuff == ${STUFF.plate}
		? vec2(mod(vText.y, 4.0), ${PLATES}.0 + floor(vText.y / 4.0))
		: vec2(mod(vText.x, 2.0) * 2.0, floor(vText.x / 2.0));
	vec2 wide = stuff == ${STUFF.plate} ? vec2(1.0, 1.0) : vec2(2.0, 1.0);
	if (stuff == ${STUFF.number}) wide = vec2(0.5, 1.0);
	if (stuff == ${STUFF.sign}) { cell = vec2(0.0, ${LINES - 1}.0); wide = vec2(1.0); }
	papers = texture2D(uPaper, vec2((cell.x + vPaper.x * wide.x) / 4.0, 1.0 - (cell.y + 1.0 - vPaper.y) / ${LINES}.0));
	if (stuff == ${STUFF.plate} || stuff == ${STUFF.sign}) diffuseColor.rgb = papers.rgb;
}
// The road leaves itself on everything but the panes, most of all on tyres and rims.
if (stuff != ${STUFF.glass} && stuff != ${STUFF.pane} && !within && stuff != ${STUFF.skin}) {
	soiled = soil();
	if (stuff == ${STUFF.tyre}) soiled = 0.25 + 0.4 * soiled;
	if (stuff == ${STUFF.rim}) soiled = 0.12 + 0.6 * soiled;
	if (stuff == ${STUFF.shirt} || stuff == ${STUFF.trousers} || stuff == ${STUFF.helmet}) soiled = 0.0;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.132, 0.108), soiled * 0.75);
}
`;

export const ROUGH = /* glsl */ `
roughnessFactor = look.a;
if (stuff == ${STUFF.paint}) {
	// Two of three are metallic: flakes under the lacquer. White, taxis and vans are plain colour.
	float pale = dot(vPaint.rgb, vec3(0.33));
	bool plain = lamp(16.0) || pale > 0.55 || fract(vMove.w * 7.3) < 0.3;
	shine.x = plain ? 0.0 : 0.5;
	roughnessFactor = plain ? 0.5 : 0.36;
}
roughnessFactor = mix(roughnessFactor, 0.9, soiled);
`;

/** Lamps shine by themselves. Their strength follows the eye, which opens at night. */
export const GLOW = /* glsl */ `
{
	vec3 lit = vec3(0.0);
	float blink = step(0.5, fract(uTime * 1.45 + vMove.w));
	if (stuff == ${STUFF.headlight} && lamp(1.0))
		lit = (vText.z > 0.0 ? vec3(1.0, 0.94, 0.84) : vec3(1.0, 0.84, 0.6)) * uLamps * mix(0.015, 3.6, max(led, ledLine * 0.4));
	else if (stuff == ${STUFF.headlight} && lamp(512.0))
		lit = vec3(1.0, 0.97, 0.92) * uLamps * ledLine * 0.9;
	if (stuff == ${STUFF.taillight}) {
		if (lamp(1.0)) lit = vec3(1.0, 0.012, 0.01) * uLamps * (0.06 + 0.42 * led);
		if (lamp(2.0)) lit = vec3(1.0, 0.016, 0.012) * uLamps * (0.4 + 1.2 * led);
	}
	if ((stuff == ${STUFF.left} && lamp(4.0)) || (stuff == ${STUFF.right} && lamp(8.0)))
		lit = vec3(1.0, 0.3, 0.01) * uLamps * 1.1 * blink;
	if (stuff == ${STUFF.display} || stuff == ${STUFF.number}) lit = papers.rgb * uLamps * 0.5;
	if (stuff == ${STUFF.sign}) lit = papers.rgb * (uNight * 0.9 + 0.03) * step(1.0, vPaint.w);
	totalEmissiveRadiance += lit;
}
`;

/** Sheet metal is never quite flat, and rain stands on it in drops. */
export const DENTS = /* glsl */ `
#include <clearcoat_normal_fragment_maps>
if (shine.y > 0.0 && !within) {
	vec2 at = vBody.zy * 2.3 + vMove.w * 30.0;
	vec2 dent = vec2(cityNoise(at) - 0.5, cityNoise(at + 19.0) - 0.5) * 0.016;
	float near1 = 1.0 - smoothstep(0.002, 0.007, length(fwidth(vBody)));
	if (uWet > 0.05 && near1 > 0.0) {
		vec2 drop = vec2(vBody.z + vBody.x * 0.7, vBody.y + vBody.x * 0.4) * 70.0;
		vec2 to = fract(drop) - 0.5 + (vec2(cityHash(floor(drop)), cityHash(floor(drop) + 7.0)) - 0.5) * 0.5;
		dent += to * smoothstep(0.34, 0.2, length(to)) * step(0.5, cityHash(floor(drop) + 3.0)) * 1.4 * uWet * near1;
	}
	clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(toCity(vec3(dent.x, dent.y, dent.x)), 0.0)).xyz);
}
`;
