// How a surface in a room finds its light: the baked grid for all that comes from everywhere, the
// windows for the sun, and a picture of the room itself for what it mirrors.

export const LIT = /* glsl */ `
varying vec3 vRoom;
uniform mat4 uToRoom;
uniform mat3 uTurnRoom;
uniform vec3 uRoomEye, uGridMin, uGridSize, uMirrorAt, uRoomLow, uRoomHigh;
uniform highp sampler3D tRoomLight;
uniform float uCell, uRoofed, uMirrorKey, uMirrored;

void gridAt(vec3 at, out vec4 r, out vec4 g, out vec4 b) {
	vec3 c = clamp((at - uGridMin) / uCell, vec3(0.5), uGridSize - 0.5);
	vec3 size = vec3(uGridSize.xy, uGridSize.z * 3.0);
	r = textureLod(tRoomLight, c / size, 0.0);
	g = textureLod(tRoomLight, (c + vec3(0.0, 0.0, uGridSize.z)) / size, 0.0);
	b = textureLod(tRoomLight, (c + vec3(0.0, 0.0, uGridSize.z * 2.0)) / size, 0.0);
}
/** Light on a surface from a mean and a side it leans to, never negative (Graham Hazel, 2015). */
float leaning(vec4 v, vec3 n) {
	float size = length(v.yzw);
	if (size < 1e-7) return v.x;
	float share = min(size / max(v.x, 1e-7), 0.99);
	float q = 0.5 + 0.5 * dot(v.yzw / size, n);
	float p = 1.0 + 2.0 * share, a = (1.0 - share) / (1.0 + share);
	return v.x * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 1e-4), p));
}
/** Irradiance over pi on a surface that faces n. */
vec3 lightAt(vec3 at, vec3 n) {
	vec4 r, g, b;
	// A step off the wall, or half of the light would be taken from inside it.
	gridAt(at + n * uCell * 0.55, r, g, b);
	return vec3(leaning(r, n), leaning(g, n), leaning(b, n));
}
/** The room's own picture was taken from one place; seen from another, its walls stand elsewhere. */
vec3 boxed(vec3 at, vec3 way) {
	vec3 w = mix(vec3(1e-4), way, step(1e-4, abs(way)));
	vec3 far3 = max((uRoomLow - at) / w, (uRoomHigh - at) / w);
	return at + way * max(min(far3.x, min(far3.y, far3.z)), 0.0) - uMirrorAt;
}
`;

export const INDIRECT = /* glsl */ `
#if defined( RE_IndirectDiffuse )
	vec3 roomNormal = normalize(uTurnRoom * (vec4(geometryNormal, 0.0) * viewMatrix).xyz);
	vec3 roomLit = lightAt(vRoom, roomNormal);
	// The city's ambient occlusion takes a ceiling for ground under a roof, for it sees no sky. What
	// looks straight down is therefore kept out of it (see the alpha in material.ts).
	vec3 roomFlat = cross(dFdx(vRoom), dFdy(vRoom));
	roomFlat *= sign(dot(roomFlat, roomNormal)) * inversesqrt(max(dot(roomFlat, roomFlat), 1e-20));
	float roomDown = smoothstep(0.985, 0.997, -roomFlat.y);
	// Exactly what the alpha leaves of that shade, so the way from one to the other shows no band.
	float roofed = 1.0 / mix(1.0 / uRoofed, 1.0, roomDown);
	// Only the room's own light counts in here, not the city's.
	irradiance = roomLit * PI * roofed;
#endif
#if defined( RE_IndirectSpecular )
	{
		vec3 roomWay = normalize(uTurnRoom * (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz);
		vec3 seenLight = lightAt(vRoom, roomWay);
		#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
			// What is darker here than where the picture was taken mirrors less.
			float here = dot(roomLit, vec3(0.21, 0.72, 0.07));
			float scale = clamp(sqrt(here / max(uMirrorKey, 1e-6)), 0.35, 1.6);
			vec3 way = boxed(vRoom, roomWay);
			radiance = mix(seenLight, textureLod(envMap, way, roughnessToMip(material.roughness)).rgb * scale,
				uMirrored) * roofed;
			#ifdef USE_CLEARCOAT
				vec3 coatWay = normalize(uTurnRoom * (vec4(reflect(-geometryViewDir, geometryClearcoatNormal), 0.0) * viewMatrix).xyz);
				clearcoatRadiance = mix(seenLight, textureLod(envMap, boxed(vRoom, coatWay),
					roughnessToMip(material.clearcoatRoughness)).rgb * scale, uMirrored) * roofed;
			#endif
		#else
			radiance = seenLight * roofed;
			#ifdef USE_CLEARCOAT
				clearcoatRadiance = seenLight * roofed;
			#endif
		#endif
	}
#endif
`;

/** What one sees through glass or an open door: sky above, the street below. */
export const OUTSIDE = /* glsl */ `
uniform vec3 uOutSky, uOutLand;
vec3 outside(vec3 way) {
	vec3 low = mix(uOutLand, uOutLand * 1.5, smoothstep(-0.25, 0.0, way.y));
	return mix(low, uOutSky * (1.0 - 0.25 * max(way.y, 0.0)), smoothstep(0.0, 0.22, way.y));
}
`;
