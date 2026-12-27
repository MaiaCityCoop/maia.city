// What this water mirrors, as a stand-in: a wall of wood on both banks whose crowns close over the
// stream except for a ragged strip of sky, the concrete wall, the bridge with its dark mouth and the
// open street above it. A ray is sent from the water's surface and meets these where they stand, so
// the lights of the sky wander as the water leans. Leaves come and go with the season.
import { BRIDGE, WALL, ZERO } from '../plan';

const f = (v: number) => v.toFixed(3);

/** Goes after three's own reading of the sky's picture; needs vCity, tMatter and toStream(). */
export const GORGE_GLSL = /* glsl */ `
/** x half width of the strip of sky, y share of holes in the crowns, z how much of it is leaves. */
uniform vec3 uCrowns;
/** The wood's own colour, as a share of the light on level ground. */
uniform vec3 uWood, uLand;
uniform float uGlare;

/** The street's lamps over the bridge, the only light down here at night: x, height, z. */
const vec3 LAMP_A = vec3(904.0, 8.6, -663.0), LAMP_B = vec3(918.5, 8.6, -659.0);
const vec3 LAMPLIGHT = vec3(1.0, 0.66, 0.34);
/** Light of the lamps on something that faces up, against a white sheet. */
vec3 lamps(vec3 at, vec3 up) {
	vec3 a = LAMP_A - at, b = LAMP_B - at;
	float aa = dot(a, a), bb = dot(b, b);
	return LAMPLIGHT * uNight * 16.0 * (max(dot(up, a), 0.0) / (aa * sqrt(aa)) + max(dot(up, b), 0.0) / (bb * sqrt(bb)));
}
/** Their pictures in the water. */
vec3 lampSeen(vec3 at, vec3 way, float spread) {
	float wide = 0.0006 + spread * spread * 0.5;
	float a = 1.0 - dot(normalize(LAMP_A - at), way), b = 1.0 - dot(normalize(LAMP_B - at), way);
	return LAMPLIGHT * uNight * 0.02 / wide * (exp(-a / wide) + exp(-b / wide));
}
vec3 heaven(vec3 way, float spread) {
	#ifdef USE_ENVMAP
	return textureLod(envMap, envMapRotation * normalize(vec3(way.x, max(way.y, 0.08), way.z)),
		roughnessToMip(clamp(spread, 0.05, 0.5))).rgb * envMapIntensity * uGlare;
	#else
	return uLand * uGlare;
	#endif
}
/** at: x and z of the city, y over the stream. spread: how far the ray scatters, in radians. */
vec3 gorge(vec3 at, vec3 way, float spread) {
	float up = max(way.y, 0.015);
	// Never finer than a hand: a single leaf's gap is no light any more down here.
	float lod = clamp(log2(spread * 260.0), 3.3, 6.0);
	// The banks: where the ray would meet a wall of trunks and undergrowth.
	float side = way.x > 0.0 ? (919.0 - at.x) / max(way.x, 1e-3) : (at.x - 901.5) / max(-way.x, 1e-3);
	float back = way.z > 0.0 ? (-668.5 - at.z) / max(way.z, 1e-3) : (at.z + 745.0) / max(-way.z, 1e-3);
	float way_ = min(side, back);
	vec3 hit = at + way * way_;
	float high = max(hit.y, 0.0);
	float seen = way.z > 0.0 && back < side ? hit.x : hit.z;
	float bark = textureLod(tMatter, vec2(seen * 0.35, high * 0.045), lod).a;
	float leaf = textureLod(tMatter, vec2(seen, high) * 0.115, lod).a;
	// Dark between the trunks, lighter where the leaves see the sky.
	vec3 wood = uWood * uLand * (0.18 + 1.5 * smoothstep(1.0, 13.0, high) * mix(0.4, 1.6, leaf)) * mix(0.55, 1.25, bark);
	// Crowns over the stream, thirteen metres up.
	vec2 q = at.xz + way.xz * (13.0 / up);
	float clump = 0.62 * textureLod(tMatter, q * 0.071, lod).a + 0.38 * textureLod(tMatter, q * 0.27 + 0.4, lod).a;
	// Bare crowns have no edge: light and twigs run into each other.
	float soft = 0.08 + 0.2 * (1.0 - uCrowns.z) + spread * 1.4;
	float off = abs(q.x - 911.0 - 0.02 * (q.y + 680.0)) - uCrowns.x;
	float open = 1.0 - smoothstep(-soft, soft, off * 0.16 + (clump - 0.5) * 1.7);
	float ahead = at.z - q.y;
	open *= 1.0 - smoothstep(14.0, 46.0, ahead + (clump - 0.5) * 20.0);
	open = max(open, smoothstep(1.0 - uCrowns.y - soft, 1.0 - uCrowns.y + soft, clump * 1.15) * smoothstep(0.12, 0.4, way.y));
	vec3 light = mix(wood * mix(1.0, 1.35, clump), heaven(way, spread), open);
	if (way.z > 0.0 && back < side) {
		// The bridge: a dark mouth, stained stone, and over the parapet the light of the street.
		float mouth = (hit.x - ${f((BRIDGE.mouth[0] + BRIDGE.mouth[1]) / 2)}) / ${f((BRIDGE.mouth[1] - BRIDGE.mouth[0]) / 2)};
		float arch = ${f(BRIDGE.crown)} * sqrt(max(1.0 - mouth * mouth, 0.0));
		vec3 stone = uLand * vec3(0.05, 0.045, 0.036) * mix(0.6, 1.3, bark) * smoothstep(arch - 0.1, arch + 0.2, high);
		float top = smoothstep(${f(BRIDGE.top)} - 0.3 - spread * 6.0, ${f(BRIDGE.top)} + 0.3 + spread * 6.0, high);
		light = mix(stone, mix(wood * 1.3, heaven(way, spread), smoothstep(0.3, 0.75, clump + way.y - uCrowns.z * 0.3)), top);
	} else if (way.x > 0.0 && hit.z > ${f(WALL.end - 1)}) {
		vec3 wall = uLand * vec3(0.045, 0.047, 0.022) * mix(0.5, 1.3, bark) * smoothstep(0.0, 1.2, high + 0.2);
		light = mix(wall, light, smoothstep(${f(WALL.top)} - spread * 4.0, ${f(WALL.top)} + 0.1 + spread * 4.0, high));
	} else {
		light *= mix(0.45, 1.0, smoothstep(0.2, 1.0 + spread * 4.0, high));
	}
	return uNight > 0.0 ? light + lampSeen(at, way, spread) : light;
}
const float STREAM = ${f(ZERO)};
`;
