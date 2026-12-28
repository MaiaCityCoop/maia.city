// Hair as cards (measured/hair.ts): each shows a lock that was painted hair by hair at the start
// (strand-paint.ts), over a closed ground of the same strands. Rims break up into fine hairs, and
// further off the smaller copies of the picture keep all of it calm and as full as near by.
import { CARD, LOCKS } from '../measured/hair-locks';
import { UNDER } from './ground.glsl';

/** Needs strands.glsl.ts (covered, bends, lets, runs) before it. */
export const CARDS = /* glsl */ `
uniform highp sampler2DArray uStrands;
/** How much one broad band of light lies on this hair: all of it on long, none on curls. */
float sleek = 0.5;
/** How much of that light this strand sends back: in black hair nothing else tells strands apart. */
float glints = 1.0;
/** What the painted locks say at a place: cover, lightness, height in the lock, shift of the shine. */
vec4 painted(vec2 at, int lock, vec2 dx, vec2 dy) {
	// A little sharper than a pixel: its four samples and the next cards soften it again.
	return textureGrad(uStrands, vec3(at, float(lock)), dx * 0.8, dy * 0.8);
}
/** One card or the ground under all, in the colour of the hair. */
vec3 strandTone(vec3 hair, vec4 s, float v, float deep) {
	// Fair hair lets light through, so its hollows are not as dark.
	float fair = smoothstep(0.03, 0.35, dot(hair, vec3(0.3333)));
	// White hair keeps its hollows and stays below white, or a lamp would wash all strands out of it.
	float white = smoothstep(0.35, 0.75, dot(hair, vec3(0.3333)));
	hair *= mix(1.0, 0.74, white);
	float hollow = mix(mix(0.5, mix(0.78, 0.6, white), fair), 1.06, smoothstep(0.1, 0.8, s.b));
	float root = mix(1.0 - deep * (1.0 - 0.5 * fair), 1.0, smoothstep(0.0, 0.55, v));
	bends = 1.1 * (s.a - 0.5);
	hairy = 1.0;
	glints = mix(0.55, 1.3, smoothstep(0.25, 0.75, s.b)) * (0.4 + 1.2 * s.g);
	return greyed(hair, s.a - 0.5 + 0.8 * (s.g - 0.5)) * (2.0 * s.g) * hollow * root;
}
${UNDER}
/** One card: across it \`vLock.x\`, from its root to its tips \`vLock.y\`, which way it runs \`vLock.zw\`. */
vec3 cardPaint(vec3 hair, vec3 r, float px) {
	runs = vLock.zw;
	int lock = (vCode / ${CARD.lock}) % ${LOCKS.length};
	float id = float(vCode / ${CARD.tone}), own = fract(id * 0.61803 + vSeed * 3.7);
	vec4 s = painted(vLock.xy, lock, dFdx(vLock.xy), dFdy(vLock.xy));
	// A flat card seen from its edge would be a wire against the sky.
	vec3 level_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));
	float edge = smoothstep(0.02, 0.3, abs(dot(level_, normalize(vViewPosition))) / max(length(level_), 1e-12));
	covered = clamp((s.r * edge - 0.5) * 1.4 + 0.5, 0.0, 1.0);
	// It comes out from between the others hair by hair: a blunt beginning would be a dab of paint.
	// At the rim one looks at what lies behind it, there it has to be whole.
	covered *= mix(1.0, smoothstep(0.0, 0.3, vLock.y * (lock < 4 ? 2.4 : 1.0) + 0.55 * (s.b - 0.5)), smoothstep(0.25, 0.6, faced));
	if (covered < 0.12) discard;
	sleek = lock < 4 || lock == 8 || lock == 9 ? 1.0 : lock < 8 ? 0.45 : 0.0;
	skyHere = mix(0.35, 1.0, vShade);
	lets = (1.0 - 0.5 * s.b) * vShade;
	vec3 c = strandTone(hair, s, vLock.y, lock > 3 && lock < 8 ? 0.1 : 0.22) * (1.0 + 0.06 * (own - 0.5));
	return c * mix(0.5, 1.0, vShade) + 0.004;
}
`;

/**
 * Light on hair: it runs over the head as one, not over each card. Along the strands lie two bands,
 * a narrow pale one nearer to the root and a broad one in the colour of the hair nearer to the tips,
 * and every strand has them a little higher or lower than the next. On long hair the broad one is
 * one band round the head. Black hair has no colour to send back, so there the pale one is broader.
 */
export const CARDS_LIGHT = /* glsl */ `
		vec3 seen = normalize(vViewPosition), smooth_ = normalize(strandFrom(normal) + 1e-5);
		vec3 strand = normalize(smooth_ + normal * bends), own = diffuseColor.rgb;
		float light_ = dot(own, vec3(0.3333)), dark_ = 1.0 - smoothstep(0.012, 0.07, light_), white_ = smoothstep(0.35, 0.7, light_);
		float pale_ = glints * mix(mix(0.6, 1.0, sleek), 1.5, dark_ * sleek) * (1.0 - 0.6 * white_), band_ = 0.1 * sleek * (1.0 - 0.7 * white_);
		// The crown is nearly flat: all of it would answer the sun at once, as a grey plate on dark hair.
		pale_ *= 1.0 - 0.6 * dark_ * smoothstep(0.45, 0.85, dot(normal, upHere));
		#if NUM_DIR_LIGHTS > 0
			vec3 to_ = directLight.direction, half_ = normalize(seen + to_);
			float a_ = dot(normalize(strand - 0.1 * normal), half_), b_ = dot(normalize(strand + 0.16 * normal), half_), c_ = dot(normalize(smooth_ + 0.15 * normal), half_);
			float falls = dot(normal, to_), faces = smoothstep(-0.2, 0.7, falls);
			float narrow = pow(max(1.0 - a_ * a_, 0.0), mix(60.0, 26.0, dark_ * sleek)), broad = pow(max(1.0 - b_ * b_, 0.0), 9.0), band = pow(max(1.0 - c_ * c_, 0.0), 11.0);
			// Light goes on through hair: its shaded side is never black.
			reflectedLight.directDiffuse += directLight.color * own * 0.3183 * skyHere * max((falls + 0.5) / 1.5 - max(falls, 0.0), 0.0);
			// Through the middle of a head no sun comes, only through its thin rim.
			float behind = pow(max(dot(-seen, to_), 0.0), 4.0), rim = pow(1.0 - min(abs(dot(normal, seen)), 1.0), 2.0);
			vec3 through = own / max(max(own.r, own.g), 0.02);
			reflectedLight.directSpecular = directLight.color * skyHere * (faces * (0.022 * pale_ * narrow + (0.15 * broad * (1.0 - 0.5 * white_) + band_ * band) * (own + 0.012))
				+ behind * lets * mix(0.04, 0.4, rim) * through * (own + 0.02));
		#endif
		float up_ = dot(normalize(strand + 0.08 * normal), normalize(seen + upHere)), over_ = dot(normalize(smooth_ + 0.08 * normal), normalize(seen + upHere));
		float glance = max(1.0 - up_ * up_, 0.0), sheet_ = max(1.0 - over_ * over_, 0.0);
		reflectedLight.indirectSpecular = reflectedLight.indirectDiffuse / max(own, vec3(0.02))
			* ((own + 0.01) * (0.4 * pow(glance, 6.0) + 2.0 * band_ * pow(sheet_, 7.0)) * (1.0 - 0.5 * white_) + 0.02 * pale_ * pow(glance, mix(22.0, 12.0, dark_ * sleek)));`;
