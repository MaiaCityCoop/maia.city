// Bare skin: what it is made of and how light goes through it. Light enters, wanders, and comes out
// a little further on, red first: so a shadow on skin has a soft red edge, and thin ears glow.
import { GLOVED, HAND_MARK } from '../models/paint';

export const FLESH = /* glsl */ `
/** How thin the flesh is here: 1 for ears, wings of the nose, fingers. */
float thinHere = 0.0;
/** Chance in space, 0 to 1, without the stripes a plane laid through a body leaves. */
float flesh3(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec2 a = i.xy + i.z * vec2(37.0, 17.0), b = a + vec2(37.0, 17.0);
	return mix(
		mix(mix(cityHash(a), cityHash(a + vec2(1, 0)), f.x), mix(cityHash(a + vec2(0, 1)), cityHash(a + vec2(1, 1)), f.x), f.y),
		mix(mix(cityHash(b), cityHash(b + vec2(1, 0)), f.x), mix(cityHash(b + vec2(0, 1)), cityHash(b + vec2(1, 1)), f.x), f.y), f.z);
}
float inOval(vec2 p, vec2 at, vec2 size) {
	vec2 d = (p - at) / size;
	return 1.0 - smoothstep(0.6, 1.3, dot(d, d));
}
/** What blood adds to skin: much to fair skin, little to dark. */
vec3 blooded(vec3 c, float much) {
	vec3 red = mix(vec3(0.98, 0.86, 0.84), vec3(1.03, 0.77, 0.73), smoothstep(0.08, 0.4, c.g));
	return c * mix(vec3(1.0), red, much);
}
/** Freckles: round spots of all sizes under two millimetres, thick in some places and rare in others. */
float freckles(vec3 r, float own, float patchy) {
	float most = 0.0;
	for (int k = 0; k < 2; k++) {
		vec3 q = r.yzx * (k == 0 ? 210.0 : 330.0) + r.zxy * 47.0 + own + float(k) * 7.3, cell = floor(q);
		float a = cityHash(cell.xy + cell.z * 3.7), b = cityHash(cell.yz + cell.x * 1.9 + 5.1), d = cityHash(cell.zx + cell.y * 2.3 + 9.3);
		float size = 0.12 + 0.24 * d * d;
		most = max(most, step(fract(a * 7.0 + b), 0.95 * patchy) * smoothstep(size, size * 0.35, length(fract(q) - 0.3 - 0.4 * vec3(a, b, d))));
	}
	return most;
}
/** Bare skin is never one colour: blood under it in patches, moles, freckles, and pores near by. */
vec3 bareSkin(vec3 skin, vec3 r, float px) {
	float own = vSeed * 31.0;
	float blood = flesh3(r * 34.0 + own), patchy = flesh3(r * 95.0 + own * 1.7);
	vec3 c = blooded(skin, 0.42 * (blood - 0.35) + 0.3 * (patchy - 0.5));
	c *= 1.0 + 0.09 * (flesh3(r * 60.0 - own) - 0.5);
	float near = 1.0 - smoothstep(0.0007, 0.0022, px);
	if (near > 0.0) {
		// Pores are light on relief, not colour: fine ones all over, deeper round the nose and on cheeks.
		float pores = flesh3(r * 1500.0) - 0.5, deep = smoothstep(0.35, 0.75, flesh3(r * 45.0 + own * 0.3));
		standsOut += near * (pores * mix(0.000018, 0.00005, deep) + (flesh3(r * 640.0) - 0.5) * 0.00005);
		c *= 1.0 + near * 0.03 * pores;
	}
	// A mole here and there, and every eighth has freckles.
	vec3 cell = floor(r * 52.0 + own), middle = vec3(0.35) + 0.3 * vec3(cityHash(cell.xy + cell.z * 3.7), cityHash(cell.yz + 5.1), cityHash(cell.zx + 9.3));
	float round_ = length((fract(r * 52.0 + own) - middle) / 52.0);
	float mole = step(0.72, cityHash(cell.xz * 1.7 + cell.y * 0.31)) * smoothstep(0.0017, 0.001, round_) * (1.0 - smoothstep(0.002, 0.004, px));
	float freckled = step(0.92, fract(vSeed * 13.31)) * smoothstep(0.2, 0.34, skin.g);
	if (freckled > 0.0) freckled *= px < 0.003 ? freckles(r, own, blood) * (1.0 - smoothstep(0.0015, 0.003, px)) : 0.0;
	mole = max(0.55 * mole, 0.42 * freckled);
	// The dyes are those of a warm photograph; by daylight there is less red in skin than one thinks.
	c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.1, 0.99, 0.9), 0.2);
	return c * mix(vec3(1.0), vec3(0.66, 0.5, 0.42), mole);
}
/** The last joint of a measured finger: redder to its end, the crease of the joint, and the nail with
 * its pale moon, its fold of skin around it and its white edge. */
vec3 fingerTip(vec3 c, vec3 skin, float px) {
	float along = vLock.y * 1.2, soft_ = 0.012 + px * 45.0;
	c = blooded(c, 0.5 * smoothstep(0.1, 0.7, along));
	if (vLock.x < 0.02) return c;
	float across = abs(vLock.x - 0.5) / 0.33, t = (along - 0.4) / 0.6;
	// A rounded field: straight sides, a bow at its root and at its end.
	float bow = 0.12 * across * across;
	float edge = min(min((1.0 - across) * 0.6, t - bow), 1.0 - t - 1.6 * bow);
	float nail = smoothstep(-soft_, soft_, edge);
	c *= 1.0 - 0.3 * smoothstep(0.09 + soft_, 0.0, abs(edge)) * (1.0 - nail);
	vec3 plate = mix(blooded(skin, 0.6), vec3(0.62, 0.46, 0.41), 0.35);
	plate = mix(plate, plate * 1.12 + 0.03, 0.6 * smoothstep(0.05, 0.0, t - 0.22 + 0.4 * across * across));
	plate = mix(plate, vec3(0.6, 0.56, 0.5), 0.75 * smoothstep(0.86, 0.9, t + bow));
	gloss = mix(gloss, 0.34, nail);
	standsOut += 0.00025 * nail;
	return mix(c, plate, nail);
}
/** Bare arms and legs are browner than faces, elbows, knees and knuckles redder; in winter hands
 * wear gloves. */
vec3 limbPaint(vec3 skin, vec3 r, float px) {
	bool arm = vLimb.x > 0.5 && vLimb.x < 1.5;
	if (vCode >= ${GLOVED} && arm && r.y < 0.93) {
		float knit = strands(r.xy * 420.0 + r.z * 300.0, px * 420.0);
		standsOut = knit * 0.0006;
		gloss = 0.85;
		return mix(vec3(0.03, 0.031, 0.035), vec3(0.075, 0.05, 0.035), step(0.7, fract(vSeed * 31.7))) * (1.0 + 0.4 * knit);
	}
	fleshy = 1.0;
	// Its shade was taken with the arm at the thigh; it swings, and light comes in between.
	if (arm) skyHere = max(skyHere, mix(0.8, 0.94, smoothstep(0.905, 0.86, r.y)));
	vec3 c = bareSkin(skin, r, px);
	if (vLimb.x > 0.5) c *= vec3(0.9, 0.87, 0.86);
	float joint = max(smoothstep(0.045, 0.0, abs(r.y - 1.142)) * step(0.0, r.z), smoothstep(0.05, 0.0, abs(r.y - 0.49)) * step(r.z, 0.0));
	if (arm && r.y < 0.93) {
		// Knuckles and finger tips; the back of a hand shows its veins.
		float knuckle = max(smoothstep(0.012, 0.003, abs(r.y - 0.802)), smoothstep(0.013, 0.004, abs(r.y - 0.765)));
		c = blooded(c, 0.2 * smoothstep(0.93, 0.84, r.y) + 0.3 * knuckle + 0.2 * smoothstep(0.76, 0.735, r.y));
		thinHere = 0.5 * smoothstep(0.8, 0.76, r.y);
		float vein = 1.0 - smoothstep(0.0, 0.14, abs(cityNoise(vec2(r.z * 85.0 + vSeed * 9.0, r.y * 26.0)) - 0.5));
		float back = smoothstep(0.002, 0.012, abs(r.x) - 0.188) * smoothstep(0.8, 0.82, r.y) * smoothstep(0.93, 0.9, r.y);
		standsOut += 0.00022 * vein * back;
		c *= 1.0 - vec3(0.05, 0.025, 0.01) * vein * back;
	}
	c = blooded(c, 0.55 * joint);
	gloss = 0.66;
	if (arm && (vCode / ${HAND_MARK.nail}) % 2 == 1) {
		c = mix(c * vec3(1.12, 0.94, 0.9), vec3(0.66, 0.5, 0.45), 0.4);
		gloss = 0.32;
	}
	return arm && vLock.y > 0.02 ? fingerTip(c, skin, px) : c;
}
`;

/** After everything has been lit: instead of plaster's hard edge, skin's soft one. */
export const FLESH_LIGHT = /* glsl */ `
	if (fleshy > 0.5) {
		// Skin passes light on within itself, so its shaded side is never as dark as that of cloth.
		reflectedLight.indirectDiffuse *= vec3(1.25, 1.18, 1.13);
		#if NUM_DIR_LIGHTS > 0
			float leans = dot(normal, directLight.direction);
			vec3 wander = vec3(0.23, 0.13, 0.085) * (1.0 + 0.9 * thinHere);
			vec3 spread = max((vec3(leans) + wander) / ((1.0 + wander) * (1.0 + wander)), 0.0);
			// Of the sun, and of nothing else that shines here, a chin keeps some from its neck.
			vec3 past = pastChin((vec4(directLight.direction, 0.0) * viewMatrix).xyz);
			reflectedLight.directDiffuse += (spread * past - max(leans, 0.0)) * directLight.color * cityLit
				* mix(1.0, skyHere, 0.35) * BRDF_Lambert(diffuseColor.rgb);
			reflectedLight.directDiffuse = max(reflectedLight.directDiffuse, vec3(0.0));
			reflectedLight.directSpecular *= past;
		#endif
		// Down hides the sheen that a smooth body has along its outline.
		float edgeOn = smoothstep(0.6, 0.15, abs(dot(normal, normalize(vViewPosition))));
		reflectedLight.directSpecular *= mix(0.72, 0.2, edgeOn);
		reflectedLight.indirectSpecular *= mix(0.6, 0.15, edgeOn);
	}
`;
