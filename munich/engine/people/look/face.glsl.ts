// Skin and faces, painted from where a point lies on the standing head: brows, lids, lips, beards,
// the red of blood and the lines of age. The relief under it is real (models/head.ts); the lids
// are opened here, and the eyeball behind them is a thing of its own.
import { FACE_MARK } from '../models/paint';

const has = (mark: number) => `(vCode / ${mark}) % 2 == 1`;

export const FACE = /* glsl */ `
float inOval(vec2 p, vec2 at, vec2 size) {
	vec2 d = (p - at) / size;
	return 1.0 - smoothstep(0.75, 1.15, dot(d, d));
}
/** Metres to the edge of the open eye, positive inside. */
float eyeGap(vec2 side, bool old) {
	float across = (side.x - 0.0312) / 0.0138;
	float bow = max(1.0 - across * across, 0.0);
	float y = side.y - 1.6525 - 0.0009 * across;
	return min((old ? 0.0028 : 0.0037) * pow(bow, 0.6) - y, y + 0.0040 * pow(bow, 0.8)) - step(1.0, abs(across));
}
/** Where a beard grows: jaw, chin and upper lip. */
float beardAt(vec2 side, float z) {
	float jaw = smoothstep(1.618, 1.592, side.y - 0.42 * side.x + 0.012) * smoothstep(1.525, 1.55, side.y)
		* smoothstep(0.02, -0.02, z);
	float arch = 1.6125 - 0.3 * side.x;
	float lip = 0.85 * smoothstep(arch + 0.001, arch - 0.004, side.y) * smoothstep(1.592, 1.599, side.y)
		* smoothstep(0.036, 0.024, side.x) * smoothstep(-0.002, 0.004, side.x);
	return max(jaw, lip) * step(z, 0.02);
}
/** Bare skin is never one colour: blood under it, and pores where one stands near enough. */
vec3 bareSkin(vec3 skin, vec3 r, float px) {
	float blood = cityNoise(r.xy * 38.0 + r.z * 30.0 + vSeed * 30.0);
	float spots = cityNoise(r.xy * 150.0 + r.zx * 90.0 + vSeed * 9.0);
	float pores = (cityNoise(r.xy * 900.0 + r.z * 700.0) - 0.5) * (1.0 - smoothstep(0.2, 0.55, px * 900.0));
	standsOut = pores * 0.00012;
	vec3 c = skin * (1.0 + vec3(0.02, -0.07, -0.07) * (blood - 0.4));
	return c * (1.0 - 0.07 * smoothstep(0.62, 0.9, spots) + 0.1 * pores);
}
vec3 facePaint(vec3 skin, vec3 r, float px) {
	vec2 side = vec2(abs(r.x), r.y);
	bool man = ${has(FACE_MARK.man)}, old = ${has(FACE_MARK.old)}, eyes = ${has(FACE_MARK.eyes)};
	float front = smoothstep(-0.05, -0.07, r.z);
	vec3 hair = vUnder;
	vec3 c = bareSkin(skin, r, px);
	// Blood shows through fair skin, hardly through dark.
	vec3 red = c * mix(vec3(0.97, 0.9, 0.88), vec3(1.03, 0.8, 0.76), smoothstep(0.1, 0.45, skin.g));
	c = mix(c, red, 0.55 * front * inOval(side, vec2(0.043, 1.624), vec2(0.024, 0.022)));
	c = mix(c, red, 0.6 * front * inOval(side, vec2(0.0, 1.621), vec2(0.015, 0.012)));
	c = mix(c, red * 0.95, 0.6 * smoothstep(0.072, 0.078, side.x) * step(1.6, r.y));
	// Around the eyes the skin is thin and darker.
	c *= 1.0 - vec3(0.17, 0.22, 0.2) * front * inOval(side, vec2(0.0305, 1.6535), vec2(0.0215, 0.0145));
	float gap = eyeGap(side, old);
	if (front > 0.5) {
		if (eyes && px < 0.0035) {
			if (gap > 0.0) discard;
			float lash = smoothstep(man ? -0.0014 : -0.0021, -0.0002, gap) * step(1.6525, r.y);
			c = mix(c, vec3(0.02, 0.014, 0.012), lash * (man ? 0.7 : 0.92));
			c = mix(c, red * 0.8, 0.5 * smoothstep(-0.0012, 0.0, gap) * step(r.y, 1.6525));
			// The fold over the lid.
			float fold = abs(r.y - 1.6595 + 9.0 * (side.x - 0.031) * (side.x - 0.031));
			c *= 1.0 - 0.3 * smoothstep(0.0014, 0.0002, fold) * inOval(side, vec2(0.031, 1.66), vec2(0.0155, 0.006));
		} else {
			// Far off an eye is a dark spot with a little white beside it.
			vec3 ball = mix(vec3(0.27, 0.24, 0.22), vec3(0.04, 0.03, 0.026), inOval(side, vec2(0.031, 1.653), vec2(0.0085, 0.0075)));
			c = mix(c, ball, smoothstep(-0.0006, 0.0008, gap));
			c = mix(c, vec3(0.03, 0.02, 0.016), 0.5 * inOval(side, vec2(0.032, 1.6578), vec2(0.0148, 0.0019)));
		}
	}
	float hairs = 0.55 + 0.45 * smoothstep(0.3, 0.7, cityNoise(vec2(side.x * 420.0 + r.y * 500.0, r.y * 380.0 - side.x * 700.0)));
	float arch = 1.6755 + 0.0045 * (1.0 - pow(abs(side.x - 0.037) / 0.02, 2.0)) - (man ? 0.0012 : 0.0);
	float brow = smoothstep(man ? 0.0046 : 0.0031, 0.0006, abs(r.y - arch)) * smoothstep(0.0095, 0.0155, side.x) * smoothstep(0.0555, 0.046, side.x);
	c = mix(c, hair * 0.6, front * brow * hairs * (man ? 0.82 : 0.66) * (px > 0.0035 ? 0.75 : 1.0));
	float lipstick = man ? 0.0 : smoothstep(0.55, 0.6, fract(vSeed * 5.3));
	float bow = 1.5912 + 0.0088 * (1.0 - pow(side.x / 0.0235, 1.7)) - 0.0016 * smoothstep(0.005, 0.0, side.x);
	float under = 1.5912 - 0.0096 * (1.0 - pow(side.x / 0.022, 2.0));
	float lips = smoothstep(-0.0008, 0.0009, min(bow - r.y, r.y - under)) * front;
	vec3 lip = mix(skin * vec3(0.86, 0.52, 0.49), skin * vec3(0.72, 0.2, 0.2), lipstick);
	c = mix(c, lip, 0.82 * lips);
	c = mix(c, skin * vec3(0.24, 0.1, 0.09), 0.85 * front * smoothstep(0.0013, 0.0003, abs(r.y - 1.5909 + 0.9 * side.x * side.x)) * smoothstep(0.0255, 0.021, side.x));
	c = mix(c, vec3(0.03, 0.015, 0.012), 0.8 * inOval(side, vec2(0.0068, 1.6148), vec2(0.0042, 0.0024)) * step(r.z, -0.088));
	if (old) {
		float smile = abs(side.x - 0.017 - 0.42 * (1.6165 - r.y)) + 0.05 * step(1.6165, r.y) + 0.05 * step(r.y, 1.586);
		float lines = abs(fract((r.y + 0.05 * side.x * side.x * 20.0) * 110.0) - 0.5);
		float age = 0.32 * smoothstep(0.0028, 0.0002, smile) + 0.2 * smoothstep(0.12, 0.0, lines) * smoothstep(1.69, 1.697, r.y) * smoothstep(1.725, 1.715, r.y) * smoothstep(0.05, 0.03, side.x);
		c *= 1.0 - age * front;
		standsOut -= 0.0006 * age * front;
	}
	if (man) {
		float kind = fract(vSeed * 7.31);
		float much = kind < 0.45 ? 0.08 : kind < 0.8 ? 0.3 : 0.86;
		float at = beardAt(side, r.z) * (1.0 - lips);
		float bristle = cityNoise(vec2(r.x * 1300.0 + r.z * 900.0, r.y * 420.0));
		at *= much > 0.8 ? smoothstep(0.12, 0.42, at + 0.3 * (bristle - 0.5)) : 0.7 + 0.6 * (bristle - 0.5);
		c = mix(c, hair * (0.6 + 0.6 * bristle), at * much);
		standsOut += at * much * 0.0009 * bristle;
	}
	gloss = mix(0.5, 0.4, front * inOval(side, vec2(0.0, 1.66), vec2(0.03, 0.06)));
	gloss = mix(gloss, 0.34, lips);
	return c;
}
/** Bare arms and legs are browner than faces; knuckles, elbows and knees are red. */
vec3 limbPaint(vec3 skin, vec3 r, float px) {
	vec3 c = bareSkin(skin, r, px) * (vLimb.x > 0.5 ? vec3(0.93, 0.87, 0.83) : vec3(0.97, 0.94, 0.92));
	float hand = vLimb.x > 0.5 && vLimb.x < 1.5 ? smoothstep(0.87, 0.83, r.y) : 0.0;
	float joint = max(smoothstep(0.05, 0.0, abs(r.y - 1.142)) * step(0.0, r.z), smoothstep(0.05, 0.0, abs(r.y - 0.49)) * step(r.z, 0.0));
	c = mix(c, c * vec3(1.03, 0.8, 0.75), 0.45 * joint * step(0.5, vLimb.x) + 0.5 * hand * cityNoise(r.zy * 60.0));
	gloss = 0.56;
	return c;
}
/** An eyeball seen from the front: white that is not white, iris, pupil, the shade of the lid. */
vec3 eyePaint(vec3 r) {
	vec2 look = vec2(0.0011 * sin(vSeed * 50.0), 0.0004);
	vec2 at = vec2(r.x - (r.x > 0.0 ? 0.031 : -0.031), r.y - 1.6525) - look;
	float d = length(at);
	float kind = fract(vSeed * 3.77);
	vec3 iris = kind < 0.45 ? vec3(0.075, 0.035, 0.014) : kind < 0.75 ? vec3(0.09, 0.15, 0.2) : kind < 0.9 ? vec3(0.09, 0.11, 0.055) : vec3(0.13, 0.14, 0.14);
	float rays = 0.7 + 0.6 * cityNoise(vec2(atan(at.y, at.x) * 9.0, d * 300.0));
	vec3 c = mix(vec3(0.56, 0.5, 0.47), vec3(0.5, 0.3, 0.26), smoothstep(0.007, 0.013, abs(at.x)));
	c = mix(c, iris * rays, smoothstep(0.0064, 0.0057, d));
	c *= 1.0 - 0.6 * smoothstep(0.0048, 0.006, d) * smoothstep(0.0068, 0.0061, d);
	c = mix(c, vec3(0.006), smoothstep(0.0027, 0.0021, d));
	gloss = 0.07;
	return c * (1.0 - 0.65 * smoothstep(0.0005, 0.0052, r.y - 1.6525));
}
`;
