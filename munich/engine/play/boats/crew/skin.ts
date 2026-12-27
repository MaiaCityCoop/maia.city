// How people in boats are painted: skin that is redder where blood is near, eyes, brows and lips
// on every face, cloth with folds that follow the body, and shade from the arms and the hull.
export const WIDTH = 64;
/** Texels of a row after the bones: the boat's matrix, the colours, the rest. */
export const AT = { boat: 45, colours: 48, more: 50 } as const;

export const HEAD = /* glsl */ `
uniform highp sampler2D uCrew;
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
flat varying float vPaint;
flat varying float vSeed;
varying vec3 vUnder;
vec4 crew(int id, int at) { return texelFetch(uCrew, ivec2(at, id), 0); }
vec3 colourOf(int id, int paint) {
	if (paint == 8) return vec3(0.022);
	if (paint == 9) return vec3(0.42, 0.43, 0.45);
	if (paint == 10) return vec3(0.8);
	if (paint == 11) return vec3(0.05, 0.07, 0.1);
	if (paint == 12) paint = 2;
	int c = int(crew(id, ${AT.colours} + paint / 4)[paint % 4]);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
mat3x4 boneOf(int id, int bone) {
	return mat3x4(crew(id, bone * 3), crew(id, bone * 3 + 1), crew(id, bone * 3 + 2));
}
`;
export const PLACE = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	int bones = int(b.y);
	mat3x4 held = boneOf(id, bones % 32) * (1.0 - b.z) + boneOf(id, bones / 32) * b.z;
	vec3 inBoat = vec4(a.xyz, 1.0) * held;
	vec3 turned = normalize(vec4(unpackNormal(a.w), 0.0) * held);
	mat3x4 boat = mat3x4(crew(id, ${AT.boat}), crew(id, ${AT.boat + 1}), crew(id, ${AT.boat + 2}));
	placeNow = vec4(inBoat, 1.0) * boat;
	normalNow = vec4(turned, 0.0) * boat;
`;
export const PAINTED = /* glsl */ `
	vPaint = b.x;
	vTint = colourOf(id, int(b.x));
	vRest = a.xyz;
	vec4 more = crew(id, ${AT.more});
	vSeed = more.x;
	// Laps, and what lies under the back, get little sky; so do legs down in the hull.
	vShade = b.w * mix(1.0, smoothstep(-0.25, 0.45, inBoat.y) * 0.65 + 0.35, more.y);
	vUnder = colourOf(id, 5);
`;

export const SKIN = /* glsl */ `
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
flat varying float vPaint;
flat varying float vSeed;
varying vec3 vUnder;
float oval(vec2 p, vec2 at, vec2 size) {
	vec2 d = (p - at) / size;
	return 1.0 - smoothstep(0.7, 1.2, dot(d, d));
}
vec3 face(vec3 skin, vec3 r) {
	vec2 side = vec2(abs(r.x), r.y);
	float front = smoothstep(-0.055, -0.075, r.z);
	vec3 c = skin;
	c = mix(c, skin * vec3(1.06, 0.8, 0.74), 0.4 * front * oval(side, vec2(0.043, 1.625), vec2(0.026, 0.024)));
	c = mix(c, skin * vec3(1.03, 0.82, 0.77), 0.4 * front * oval(side, vec2(0.0, 1.625), vec2(0.016, 0.022)));
	c *= 1.0 - 0.3 * front * oval(side, vec2(0.031, 1.655), vec2(0.021, 0.013));
	c = mix(c, vec3(0.6, 0.58, 0.55), front * oval(side, vec2(0.031, 1.653), vec2(0.0125, 0.0055)));
	c = mix(c, vec3(0.03, 0.022, 0.018), front * oval(side, vec2(0.0305, 1.653), vec2(0.0058, 0.0058)));
	c = mix(c, vec3(0.03, 0.02, 0.016), 0.75 * front * oval(side, vec2(0.032, 1.6595), vec2(0.0145, 0.0022)));
	c = mix(c, skin * vec3(0.3, 0.24, 0.2), 0.8 * front * oval(side, vec2(0.033, 1.677), vec2(0.018, 0.0034)));
	c = mix(c, skin * vec3(0.78, 0.42, 0.4), 0.85 * front * oval(side, vec2(0.0, 1.5905), vec2(0.024, 0.0065)));
	c = mix(c, skin * 0.3, 0.7 * front * oval(side, vec2(0.0, 1.5915), vec2(0.021, 0.0013)));
	return c * (1.0 - 0.4 * smoothstep(1.552, 1.52, r.y) * step(1.4, r.y));
}
/** Bare arms and hands: knuckles redder, fine creases across the fingers, veins, freckles. */
vec3 limbSkin(vec3 skin, vec3 r) {
	float hand = smoothstep(0.86, 0.83, r.y) * step(0.12, abs(r.x));
	// Arms that are out in the sun every day are browner than a face under a cap.
	vec3 c = skin * vec3(0.78, 0.7, 0.64) * (0.92 + 0.16 * cityNoise(r.xy * 90.0 + r.zz * 70.0));
	c = mix(c, skin * vec3(1.02, 0.76, 0.68), hand * (0.25 + 0.3 * cityNoise(r.zy * 60.0)));
	c *= 1.0 - 0.18 * hand * smoothstep(0.75, 0.95, cityNoise(vec2(r.z * 30.0, r.y * 420.0)));
	return c * (1.0 - 0.1 * smoothstep(0.72, 0.8, cityNoise(r.xy * 260.0 + r.zz * 200.0)));
}
float folds(vec3 r) {
	float a = atan(r.x, r.z);
	return cityNoise(vec2(a * 2.2 + r.y * 3.0, r.y * 13.0 + r.x * 9.0)) * 0.65
		+ cityNoise(vec2(a * 5.0 - r.y * 7.0, r.y * 27.0)) * 0.35;
}
vec3 clothOf(vec3 cloth, vec3 r) {
	float weave = cityNoise(r.xy * vec2(420.0, 420.0) + r.z * 300.0);
	float worn = cityNoise(r.xy * 9.0 + r.z * 5.0);
	cloth *= 0.9 + 0.12 * weave + 0.14 * (worn - 0.5) + 0.22 * (folds(r) - 0.5);
	if (vPaint > 11.5) {
		float gap = (r.y - 1.2) * 0.2 - abs(r.x);
		float front = step(r.z, -0.03) * step(1.2, r.y);
		cloth = mix(cloth, vUnder * (0.8 + 0.2 * weave), front * smoothstep(0.0, 0.004, gap));
		cloth *= 1.0 - 0.45 * front * (1.0 - smoothstep(0.0, 0.007, abs(gap)));
	} else if (vPaint < 2.5) {
		// Every fourth top is striped, checked or has a print.
		if (vSeed > 0.86) cloth = mix(cloth, vec3(0.7, 0.69, 0.66), step(0.52, fract(r.y * 27.0)));
		else if (vSeed > 0.74) cloth *= 1.0 - 0.35 * (step(0.6, fract(r.y * 16.0)) + step(0.6, fract((r.x + r.z) * 16.0)));
		cloth *= 1.0 - 0.35 * smoothstep(0.9, 0.875, r.y);
	} else if (vPaint < 3.5) {
		// Seams down the sides, paler knees and thighs.
		cloth *= 1.0 - 0.3 * (1.0 - smoothstep(0.002, 0.005, abs(r.z - 0.004))) * step(0.1, abs(r.x));
		cloth *= 1.0 + 0.25 * smoothstep(0.09, 0.0, abs(r.y - 0.52)) * step(r.z, 0.0);
	}
	return cloth;
}
`;
export const COLOUR = /* glsl */ `
	vec3 cloth = vTint;
	if (vPaint < 0.5) cloth = vRest.y > 1.5 ? face(vTint, vRest) : limbSkin(vTint, vRest);
	else if (vPaint < 1.5) cloth *= 0.62 + 0.55 * cityNoise(vec2(atan(vRest.x, vRest.z) * 46.0, vRest.y * 6.0))
		+ 0.14 * cityNoise(vec2(atan(vRest.x, vRest.z) * 130.0, vRest.y * 9.0));
	else if (vPaint < 3.5 || vPaint > 11.5) cloth = clothOf(vTint, vRest);
	diffuseColor.rgb = cloth;
`;
export const ROUGH = /* glsl */ `
	roughnessFactor = vPaint < 0.5 ? 0.5 : vPaint < 1.5 ? 0.5 : vPaint > 8.5 && vPaint < 11.5 ? 0.35 : vPaint > 3.5 && vPaint < 4.5 ? 0.5 : 0.9;
`;
/** Folds as bumps, only where the cloth is near enough to show them; hair lies in strands, and
 * against the light it has no smooth outline. */
export const NORMAL = /* glsl */ `
	if (vPaint > 0.5 && vPaint < 1.5) {
		float way = atan(vRest.x, vRest.z - 0.01);
		float strand = cityNoise(vec2(way * 52.0 + vRest.y * 14.0, vRest.y * 9.0));
		float lock = cityNoise(vec2(way * 11.0 + vRest.y * 6.0, vRest.y * 5.0));
		float rim = abs(dot(normal, normalize(vViewPosition)));
		if (rim < 0.62 * strand * (0.35 + lock)) discard;
		float high = lock * 0.75 + strand * 0.25;
		vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
		vec3 r1 = cross(q1, normal), r2 = cross(normal, q0);
		float det = dot(q0, r1);
		vec3 lean = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
		normal = normalize(abs(det) * normal - 0.016 * lean);
	} else if ((vPaint > 1.5 && vPaint < 3.5) || vPaint > 11.5) {
		float high = folds(vRest);
		vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
		vec3 r1 = cross(q1, normal), r2 = cross(normal, q0);
		float det = dot(q0, r1);
		vec3 lean = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
		normal = normalize(abs(det) * normal - 0.011 * lean);
	}
`;
/** Skin lets a little red light through at the edge of a shadow; shade takes the sky's part. */
export const LIGHT = /* glsl */ `
	reflectedLight.indirectDiffuse *= vShade;
	reflectedLight.indirectSpecular *= vShade * vShade;
`;
