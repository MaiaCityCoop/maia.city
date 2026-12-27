// Light under the ground, where neither sun nor sky reach: the baked light of the station the eye
// is in, the tunnel's lamps, the glow at the tunnel's end, the windows and headlights of trains.
// Places are told twice: in the station's room, and along the track (right of it, over the rails,
// metres from its start), because tunnels bend and lamps follow them.
import { LIT } from '../rooms/lit.glsl';
import { IN_SHAFT } from './stations/opening';

/**
 * Light over pi in a carriage, in lux: what its white lining sends round, and what one row of tubes
 * throws on a face a metre away. A white wall is developed bright, and never burnt out.
 */
export const CARRIAGE = { soft: 92, tubes: 84 } as const;

/** Metres between two tunnel lamps, and trains whose light counts at once. */
export const LAMPS = 24;
export const SHINING = 6;

export const HEAD = /* glsl */ `
varying vec3 vNormalAt, vSeen, vColour, vTrack, vAhead;
varying vec4 vStuff;
varying vec2 vUv, vHow;
/** Ends of the two stations this place lies between, and the number of its track. */
flat varying vec3 vPorts;
`;

export const DARK = /* glsl */ `
${LIT}
${HEAD}
uniform float uLux, uKey, uRoom, uTime, uOwn, uOpenAir;
/** Track, back end, front end, 1 or -1 for the way it runs; then speed-free strength of its lamps. */
uniform vec4 uTrain[${SHINING}];
/** From the city's directions to the track's: right of it, up, along it. */
vec3 toTrack(vec3 v) {
	vec2 a = normalize(vAhead.xz);
	return vec3(v.z * a.x - v.x * a.y, v.y, v.x * a.x + v.z * a.y);
}
float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
/** 1 between the two ports' stations' walls, 0 in the tunnel. Stations lie outside [x, y]. */
float inStation(float s) { return max(step(s, vPorts.x), step(vPorts.y, s)); }
/** A lamp on the wall, white with a touch of green as old tubes are; it hangs right of the track. */
const vec3 LAMP = vec3(0.95, 1.0, 0.86);
void lampsAt(vec3 p, vec3 n, vec3 seen, float rough, out vec3 soft, out vec3 shine) {
	soft = shine = vec3(0.0);
	float first = floor(p.z / ${LAMPS.toFixed(1)} - 0.5);
	for (int i = 0; i < 3; i++) {
		float k = first + float(i);
		float at = (k + 0.5) * ${LAMPS.toFixed(1)};
		if (at < vPorts.x + 3.0 || at > vPorts.y - 3.0) continue;
		vec3 to = vec3(2.35, 2.5, at) - p;
		float d2 = dot(to, to) + 0.04;
		vec3 way = to / sqrt(d2);
		// A tube of 60 cm in a caged glass: about 90 candela, one in twenty is out.
		float strong = 90.0 * step(0.05, hash1(k + vPorts.z * 37.0));
		float facing = max(dot(n, way), 0.0);
		soft += LAMP * strong * facing / d2;
		vec3 h = normalize(way + seen);
		float a = max(rough * rough, 0.03), nh = max(dot(n, h), 0.0);
		float q = nh * nh * (a * a - 1.0) + 1.0;
		shine += LAMP * strong * facing / d2 * min(a * a / (3.1416 * q * q), 60.0);
	}
}
/** What comes out of a station's end into the tunnel. */
vec3 portAt(vec3 p, vec3 n, float port) {
	vec3 to = vec3(0.0, 2.6, port) - p;
	float d2 = dot(to, to);
	float d = sqrt(d2);
	float open = 22.0 * abs(to.z) / max(d, 0.1);
	return vec3(uKey) * max(dot(n, to / max(d, 0.1)) + 0.05, 0.0) * open / (d2 + 9.0);
}
/** The light of trains on this track: windows along their sides, lamps ahead of them. */
vec3 trainsAt(vec3 p, vec3 n) {
	vec3 sum = vec3(0.0);
	for (int i = 0; i < ${SHINING}; i++) {
		vec4 t = uTrain[i];
		if (t.x < 0.0 || abs(t.x - vPorts.z) > 0.1) continue;
		float beside = smoothstep(t.y - 2.0, t.y + 1.0, p.z) * smoothstep(t.z + 2.0, t.z - 1.0, p.z);
		// A band of lit windows two metres up, broken by the walls between them.
		float height = exp(-pow((p.y - 1.9) * 0.62, 2.0));
		float bands = 0.72 + 0.28 * sin(p.z * 2.1 - (t.w > 0.0 ? t.z : t.y) * 2.1);
		sum += vec3(1.0, 0.96, 0.88) * beside * height * bands * 26.0 * max(0.25 - 0.75 * n.x * sign(p.x), 0.0);
		vec3 from = vec3(0.0, 1.0, t.w > 0.0 ? t.z : t.y);
		vec3 to = from - p;
		float ahead = -to.z * t.w;
		if (ahead > 0.0) {
			float d2 = dot(to, to) + 1.0, d = sqrt(d2);
			float cone = smoothstep(0.72, 0.985, ahead / d);
			sum += vec3(1.0, 0.95, 0.84) * (700.0 + 9000.0 * cone) * max(dot(n, to / d), 0.0) / d2 * uOwn;
		}
	}
	return sum;
}
/** Light over pi on a surface, wherever it stands. */
vec3 darkAt(vec3 n, vec3 trackN, vec3 seen, float rough, out vec3 shine) {
	float in01 = inStation(vTrack.z) * uRoom;
	vec3 sum = vec3(0.0);
	shine = vec3(0.0);
	// Stations other than this one are seen from far away: their mean light is enough.
	vec3 off = max(uRoomLow - vRoom, vRoom - uRoomHigh);
	bool here = uRoom > 0.5 && max(off.x, max(off.y, off.z)) < 4.0;
	if (here && in01 > 0.0) {
		// Moving stairs run on into the shaft, over or under the light that was baked for this floor.
		vec3 at = vRoom;
		#ifdef CAR
			// A train stands in its pit, but its side is lit by the platform it faces.
			if (vHow.x < 0.5 && vPorts.z > -1.0) {
				vec3 out3 = uTurnRoom * n;
				at += vec3(out3.x, 0.0, out3.z) * 0.6;
				at.y = max(at.y, 0.75);
			}
		#endif
		float high = at.y - uGridMin.y, top = uGridSize.y * uCell;
		float past = max(smoothstep(-0.7, 0.4, high - top) * (1.0 - uOpenAir), smoothstep(-0.2, -1.2, high));
		sum += mix(lightAt(at, uTurnRoom * n), vec3(uLux * ${IN_SHAFT.toFixed(1)} * max(1.0 + 0.75 * n.y, 0.35)), past) * in01;
	}
	else sum += vec3(uKey) * (0.7 + 0.3 * n.y) * inStation(vTrack.z);
	vec3 lux = trainsAt(vTrack, trackN);
	if (inStation(vTrack.z) < 1.0) {
		vec3 soft, spark;
		lampsAt(vTrack, trackN, seen, rough, soft, spark);
		lux += soft + vec3(0.25, 0.27, 0.26);
		shine = spark * uLux * (1.0 - in01);
		sum += (portAt(vTrack, trackN, vPorts.x) + portAt(vTrack, trackN, vPorts.y)) * (1.0 - in01);
	}
	return sum + lux * uLux / 3.1416;
}
`;
