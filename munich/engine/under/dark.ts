// The one material of everything that is not a station's wall: tracks, tunnels, trains and moving
// stairs. It shares its numbers, so that lamps, trains and the station light all of them alike.
import {
	AddEquation,
	CustomBlending,
	DoubleSide,
	Matrix3,
	Matrix4,
	OneFactor,
	OneMinusSrcAlphaFactor,
	ShaderMaterial,
	type Texture,
	Vector2,
	Vector3,
	Vector4,
	ZeroFactor
} from 'three';
import type { Hall } from '../rooms/hall';
import { ROOF, ROOF_GLSL, STREET } from './roof';
import { CARRIAGE, DARK, HEAD, SHINING } from './dark.glsl';
import { BENCHES, CABIN, MIRRORED } from './mirror.glsl';

/** Most lines and ends of trains there is room for on the picture of their signs. */
export const SIGNS = 80;

export const darkUniforms = () => ({
	...{ uToRoom: { value: new Matrix4() }, uTurnRoom: { value: new Matrix3() } },
	...{ uGridMin: { value: new Vector3() }, uGridSize: { value: new Vector3(1, 1, 1) } },
	...{ uRoomLow: { value: new Vector3() }, uRoomHigh: { value: new Vector3() } },
	...{ uRoomEye: { value: new Vector3() }, uMirrorAt: { value: new Vector3() } },
	...{ uCell: { value: 1 }, uRoofed: { value: 1 }, uRoofTint: ROOF, uStreet: STREET },
	...{ uMirrorKey: { value: 1 }, uMirrored: { value: 0 } },
	tRoomLight: { value: null as Texture | null },
	/** City units of one lux now, the light on a platform, and whether a station is near. */
	uLux: { value: 1e-4 },
	uKey: { value: 0.01 },
	uRoom: { value: 0 },
	/** 1 on a floor whose stairs lead to the street: over it is the sky and no lamp. */
	uOpenAir: { value: 0 },
	uTime: { value: 0 },
	/** Headlights as others see them, 0 for whoever stands in the driver's cab. */
	uOwn: { value: 1 },
	uTrain: { value: Array.from({ length: SHINING }, () => new Vector4(-1, 0, 0, 1)) },
	/** Height of the ceiling over the rails, for what a train's side mirrors. */
	uCeiling: { value: 4.4 },
	tSheet: { value: null as Texture | null },
	uSheet: { value: 32 },
	/** The printed plans, a row a line; which row belongs to a sign's. */
	tPlans: { value: null as Texture | null },
	uPlans: { value: 1 },
	uPlanOf: { value: new Float32Array(SIGNS) },
	/** What the panes of the carriage around the eye mirror: written by folk/riders.ts. */
	uBench: { value: new Float32Array(BENCHES).fill(99) },
	uFolk: { value: Array.from({ length: MIRRORED }, () => new Vector4()) },
	uGlassed: { value: new Vector2(1.78, 2.72) }
});
export type DarkUniforms = ReturnType<typeof darkUniforms>;

/** Takes over the light of the room the eye is in. */
export function lendRoom(u: DarkUniforms, hall: Hall | null, high: number): void {
	u.uRoom.value = hall?.light ? 1 : 0;
	if (!hall?.light) return;
	const from = hall.uniforms;
	u.uToRoom.value.copy(from.uToRoom.value);
	u.uTurnRoom.value.copy(from.uTurnRoom.value);
	u.uGridMin.value.copy(from.uGridMin.value);
	u.uGridSize.value.copy(from.uGridSize.value);
	u.uRoomLow.value.copy(from.uRoomLow.value);
	u.uRoomHigh.value.copy(from.uRoomHigh.value);
	u.uCell.value = from.uCell.value;
	u.tRoomLight.value = from.tRoomLight.value;
	u.uCeiling.value = high;
	u.uRoofed.value = from.uRoofed.value;
	u.uLux.value = from.uCandles.value;
	u.uKey.value = hall.light.key;
	u.uOpenAir.value = hall.light.meta.sets.some((s) => s.name === 'sky' && s.key > 0) ? 1 : 0;
}

const VERTEX = /* glsl */ `
${HEAD}
attribute vec3 aColour;
attribute vec4 aStuff;
attribute vec2 aHow;
uniform mat4 uToRoom;
varying vec3 vRoom;
#ifdef CAR
	/** Metres along the track, 1 or -1 for its way, number of the track, 1 leads, 2 is last. */
	attribute vec4 aCar;
	/** Doors to its left and right; the row of its sign; the ends of the stations around it. */
	attribute vec3 aDoors;
	attribute vec2 aPorts;
	flat varying vec2 vCab;
	varying vec3 vOwn;
#else
	attribute vec3 aTrack;
	attribute vec2 aAhead;
	attribute vec3 aPorts;
#endif
void main() {
	vec3 at = position;
	vec3 n = normal;
	vUv = uv;
	vHow = aHow;
	vStuff = aStuff;
	vColour = aColour;
	#ifdef CAR
		if (aHow.y != 0.0) {
			float open = at.x > 0.0 ? aDoors.x : aDoors.y;
			at.z += aHow.y * 0.68 * smoothstep(0.12, 1.0, open);
			at.x += sign(at.x) * 0.075 * smoothstep(0.0, 0.2, open);
		}
		vTrack = vec3(-at.x * aCar.y, at.y, aCar.x + at.z * aCar.y);
		vPorts = vec3(aPorts, aCar.z);
		vCab = vec2(aCar.w, aDoors.z);
		vOwn = at;
		vec4 place = modelMatrix * instanceMatrix * vec4(at, 1.0);
		mat3 turn = mat3(modelMatrix) * mat3(instanceMatrix);
		vNormalAt = turn * n;
		vAhead = turn * vec3(0.0, 0.0, aCar.y);
	#else
		vTrack = aTrack;
		vAhead = vec3(aAhead.x, 0.0, aAhead.y);
		vPorts = aPorts;
		vec4 place = modelMatrix * vec4(at, 1.0);
		vNormalAt = mat3(modelMatrix) * n;
	#endif
	vSeen = cameraPosition - place.xyz;
	vRoom = (uToRoom * place).xyz;
	gl_Position = projectionMatrix * viewMatrix * place;
}`;

const SURFACE = /* glsl */ `
#ifdef CAR
	flat varying vec2 vCab;
	/** Metres in the carriage: a pattern on its floor has to ride along. */
	varying vec3 vOwn;
	uniform sampler2D tSheet;
	uniform float uSheet;
	uniform sampler2D tPlans;
	uniform float uPlans, uPlanOf[${SIGNS}];
#endif
uniform float uCeiling;
/** The hall as a smooth thing mirrors it: its lit walls, and the tubes along the platform. */
vec3 hallSeen(vec3 way, vec3 trackWay, float rough) {
	vec3 w = uTurnRoom * way;
	// Below the platform's edge a train's side mirrors its floor, not the pit.
	vec3 from = vec3(vRoom.x, max(vRoom.y, 0.05), vRoom.z);
	vec3 to = boxed(from, w) + uMirrorAt;
	vec3 seen = lightAt(to - w * 0.6, -w) * 0.42;
	if (trackWay.y > 0.02) {
		float t = (uCeiling - vTrack.y) / trackWay.y;
		float x = abs(vTrack.x + trackWay.x * t);
		float blur = 0.03 + rough * t * 0.55;
		float tube = smoothstep(0.09 + blur, max(0.09 - blur, 0.0), abs(x - 2.75)) * min(0.09 / blur, 1.0);
		seen += vec3(1.0, 0.97, 0.9) * uKey * 30.0 * tube * step(t, 60.0);
	}
	return seen;
}
vec3 grained(vec3 colour, float kind, float upward, inout float rough) {
	if (kind < 0.5) return colour;
	if (kind < 1.5) {
		// Round the tunnel and along it, so that no edge runs where wall turns into roof.
		vec2 at = upward > 0.6 && vTrack.y < 0.7
			? vTrack.xz : vec2(atan(vTrack.x, vTrack.y - 1.6) * 2.7, vTrack.z);
		// Poured concrete: seams every five metres, streaks of water and thirty years of brake dust.
		float seam = smoothstep(0.03, 0.0, abs(fract(at.y / 5.0) - 0.5) * 5.0);
		float cloud = noise2(at * vec2(0.9, 0.35)) * 0.6 + noise2(at * 3.1) * 0.28 + noise2(at * 14.0) * 0.12;
		float drip = smoothstep(0.62, 0.9, noise2(vec2(at.y * 2.3, at.x * 0.18)));
		rough = 0.94 - 0.35 * drip * noise2(vec2(at.y * 0.2, 3.0));
		return colour * (0.62 + 0.72 * cloud) * (1.0 - 0.4 * seam) * (1.0 - 0.38 * drip)
			* mix(0.55, 1.0, smoothstep(0.0, 1.8, vTrack.y + 0.7));
	}
	if (kind < 2.5) {
		// Broken stones of five centimetres, each with its own grey, dark where they meet; further
		// away their mean. Rust from the wheels lies along the rails.
		float rust = exp(-pow((abs(vTrack.x) - 0.7175) * 5.0, 2.0));
		vec2 on = vTrack.xz * 19.0, cell = floor(on);
		float near = 1.0 - smoothstep(0.25, 0.9, fwidth(on.x) + fwidth(on.y));
		vec3 stone = vec3(9.0, 9.0, 0.5);
		for (int i = 0; near > 0.0 && i < 9; i++) {
			vec2 c = cell + vec2(i % 3 - 1, i / 3 - 1);
			float d = length(on - c - vec2(hash2(c), hash2(c + 17.3)));
			if (d < stone.x) stone = vec3(d, stone.x, hash2(c + 5.1));
			else stone.y = min(stone.y, d);
		}
		float gap = smoothstep(0.0, 0.32, stone.y - stone.x);
		float dirt = mix(0.72, (0.45 + 0.95 * stone.z) * (0.22 + 0.78 * gap), near)
			* (0.75 + 0.5 * noise2(vTrack.xz * vec2(1.7, 0.6)));
		return mix(colour, vec3(0.085, 0.043, 0.024), 0.7 * rust) * dirt;
	}
	#ifdef CAR
		vec2 on = upward > 0.6 ? vOwn.xz : vOwn.xy;
		float near = 1.0 - smoothstep(0.002, 0.008, fwidth(on.x) + fwidth(on.y));
		if (kind < 3.5) {
			float fleck = hash2(floor(on * 160.0));
			return colour * mix(1.0, fleck > 0.93 ? 2.1 : fleck < 0.08 ? 0.5 : 1.0, near);
		}
		// Woven cloth: threads, small lighter squares, and the shine of years where people sit.
		vec2 thread = fract(on * 240.0);
		float weave = 0.86 + 0.28 * hash2(floor(on * 240.0)) - 0.12 * step(thread.x, 0.3);
		vec2 dot2 = abs(fract(on * 16.0 + vec2(0.0, 0.5 * step(0.5, fract(on.x * 8.0)))) - 0.5);
		float square = smoothstep(0.17, 0.14, max(dot2.x, dot2.y));
		return colour * mix(1.0, weave, near) * (0.9 + 0.2 * noise2(on * 6.0)) + vec3(0.09, 0.1, 0.11) * square;
	#endif
	return colour;
}
/** Inside a carriage: two rows of tubes along the ceiling, about 400 lux on the seats. */
vec3 cabinLight(vec3 n) {
	// White lining sends light everywhere, so even what looks down is not dark.
	float sum = ${CARRIAGE.soft.toFixed(1)} * (0.96 + 0.04 * n.y) * mix(0.62, 1.0, smoothstep(1.0, 1.75, vTrack.y));
	for (int i = 0; i < 2; i++) {
		vec2 to = vec2(i == 0 ? 0.69 : -0.69, 3.13) - vTrack.xy;
		float r = max(length(to), 0.35);
		sum += ${CARRIAGE.tubes.toFixed(1)} * max(dot(n.xy, to / r) + 0.12 * abs(n.z), 0.0) / r;
	}
	return vec3(1.0, 0.965, 0.9) * uLux * sum;
}
void main() {
	vec3 n = normalize(vNormalAt) * (gl_FrontFacing ? 1.0 : -1.0);
	vec3 tn = toTrack(n);
	vec3 see = normalize(vSeen);
	float rough = clamp(vStuff.x, 0.03, 1.0);
	vec3 colour = grained(vColour, vStuff.w, abs(n.y), rough);
	#ifdef CAR
		if (vStuff.z > 5.5)
			colour = 0.8 * texture2D(tPlans, vec2(vUv.x, (uPlanOf[int(vCab.y + 0.5)] + 1.0 - vUv.y) / uPlans)).rgb;
		if (vHow.x < 0.5 && vStuff.y < 0.5 && vStuff.z < 0.5) {
			// Brake dust climbs the skirts and lies on the roof, and the wash leaves streaks.
			float cloud = noise2(vOwn.zy * vec2(1.7, 2.3)), streak = noise2(vOwn.zy * vec2(11.0, 0.5));
			float dust = 0.25 * smoothstep(1.35, 0.4, vOwn.y) * (0.4 + cloud)
				+ 0.45 * smoothstep(2.95, 3.5, vOwn.y) + 0.12 * smoothstep(0.5, 0.95, streak) + 0.05 * cloud;
			colour = mix(colour, vec3(0.085, 0.07, 0.056), min(dust, 0.75));
			rough = min(rough + 0.45 * dust, 1.0);
		}
	#endif
	vec3 spark;
	vec3 light = darkAt(n, tn, toTrack(see), rough, spark);
	bool within = vHow.x > 0.5;
	if (within) { light = cabinLight(tn) + light * 0.15; spark = vec3(0.0); }
	vec3 bare = mix(vec3(0.04), colour, vStuff.y);
	float slant = pow(1.0 - max(dot(n, see), 0.0), 5.0);
	vec3 mirrors = bare + (max(vec3(1.0 - rough), bare) - bare) * slant;
	vec3 way = reflect(-see, n);
	float in01 = inStation(vTrack.z) * uRoom;
	vec3 seen = vec3(0.0);
	if (within) seen = vec3(1.0, 0.965, 0.9) * uLux * (64.0 + 380.0 * smoothstep(0.75, 0.98, way.y) * (1.0 - rough));
	else {
		if (in01 > 0.5) seen = hallSeen(way, toTrack(way), rough);
		else seen = light * 0.25;
	}
	vec3 sum = colour * (1.0 - vStuff.y) * light + mirrors * seen + spark * mirrors;
	// The city's ambient occlusion takes what looks down for ground without a sky, and a carriage or
	// a tube for a hole; the alpha keeps that much of the light out of it.
	float own = max(smoothstep(0.1, 0.85, -n.y), within ? 0.72 : 0.0);
	if (!within && in01 < 0.5) own = max(own, 0.5);
	#ifdef GLOWS
		int glow = int(vStuff.z + 0.5);
		if (glow == 1) { sum = vColour * uLux * 3200.0; own = 1.0; }
		#ifdef CAR
			float front = max(dot(see, n), 0.0);
			if (glow == 2 && vCab.x == 1.0) { sum += vec3(1.0, 0.95, 0.85) * uLux * (5000.0 + 160000.0 * pow(front, 24.0)); own = 1.0; }
			if (glow == 3 && vCab.x == 2.0) { sum += vec3(1.0, 0.035, 0.01) * uLux * 2600.0 * (0.3 + 0.7 * front); own = 1.0; }
			if (glow == 4) {
				vec4 sign4 = texture2D(tSheet, vec2(vUv.x, (vCab.y + 1.0 - vUv.y) / uSheet));
				sum = sign4.rgb * sign4.rgb * uLux * 420.0 + mirrors * seen; own = 0.9;
				// From behind one sees the housing it hangs in.
				if (!gl_FrontFacing) sum = vec3(0.035, 0.035, 0.038) * cabinLight(tn);
			}
		#endif
	#endif
	#ifdef GLASS
		// Tinted panes: what lies behind them comes through, what stands before them is mirrored.
		vec3 pane = mix(vec3(0.045), vec3(1.0), slant * 0.9);
		if (!gl_FrontFacing) {
			float ahead = -sign(vTrack.x * vOwn.x);
			vec3 turned = vec3(-ahead, 1.0, ahead);
			seen = cabinSeen(vOwn, toTrack(way) * turned, toTrack(vSeen) * turned);
			// Two sheets of tinted glass before a black tunnel send back a good part of the lit room;
			// before a lit platform one hardly notices it.
			pane = max(pane, vec3(mix(0.17, 0.06, in01)));
			// Fingers and dust on the glass catch the lamps wherever it is black behind.
			seen += vec3(1.0, 0.98, 0.94) * uLux * 6.0 * (1.0 - in01);
			spark = vec3(0.0);
		}
		gl_FragColor = vec4((pane * seen * 1.6 + spark * pane) * roofBack(vRoom.y, n.y), 0.16 + 0.8 * slant * 0.9);
		return;
	#endif
	// uRoofed undoes what the ambient occlusion takes while the city above is drawn.
	gl_FragColor = vec4(sum * mix(roofBack(vRoom.y, n.y), vec3(1.0), own), own);
}`;

export type How = { car?: boolean; glass?: boolean; glows?: boolean };

export function dark(u: DarkUniforms, { car, glass, glows = true }: How = {}): ShaderMaterial {
	return new ShaderMaterial({
		uniforms: u,
		defines: { ...(car && { CAR: 1 }), ...(glass && { GLASS: 1 }), ...(glows && { GLOWS: 1 }) },
		vertexShader: VERTEX,
		fragmentShader: `${DARK}${ROOF_GLSL}${glass ? CABIN : ''}${SURFACE}`,
		toneMapped: false,
		side: DoubleSide,
		...(glass && {
			transparent: true,
			depthWrite: false,
			blending: CustomBlending,
			blendEquation: AddEquation,
			blendSrc: OneFactor,
			blendDst: OneMinusSrcAlphaFactor,
			// The picture's alpha says how much of the light is direct; glass leaves it as it is.
			blendSrcAlpha: ZeroFactor,
			blendDstAlpha: OneFactor
		})
	});
}
