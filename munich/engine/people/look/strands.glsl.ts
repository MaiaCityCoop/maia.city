// Hair of the measured body (measured/hair.ts), near by: every strip is a tuft that is cut into
// strands along its length, over a closed darker layer; at its edge the skin itself has hair.
// Nothing here gets finer than the picture: strands fade into an even tone before they would.
import { CURLS, EDGE, STRAND, WIDTHS } from '../measured/hair-grow';

const wide = WIDTHS.map((w) => w.toFixed(4));

export const STRANDS = /* glsl */ `
/** How much of a pixel hair covers; the four samples of the picture make a soft edge of it. */
float covered = 1.0;
/** How far single strands lean out of their tuft. */
float bends = 0.0;
/** How much light comes through a tuft from behind. */
float lets = 0.0;
/** Which way strands run in the plane of a corner: level, and up. */
vec2 runs = vec2(1.0, 0.0);
/** Whether this is hair of the measured body: a strip, or the layer under all strips. */
bool isTuft() { return vPaint > 0.9 && vPaint < 1.9985 && vCode % 2 == 1; }
/** The layer under the tufts: thin at the line where hair begins, then closed. */
vec3 underPaint(vec3 hair, vec3 r, float px) {
	int flow = (vCode / ${STRAND.width}) % 4;
	vec2 at = flow == 1 ? vec2((vLock.x + float(vCode / ${STRAND.id})) * 0.016, -r.y)
		: combedAt(r, vCode / ${STRAND.id} > 3 ? 2 : 1 + flow, float((vCode / ${STRAND.id}) % 4) - 1.0);
	// Under curls it is curled as well: rings of strands side by side.
	if (flow == 0 && vCode / ${STRAND.id} == 3) {
		vec3 place = r * 95.0;
		vec2 flat_ = vec2(place.x + place.z * sign(r.x) * 0.8, place.y + place.z * 0.6);
		vec2 cell = floor(flat_), in_ = fract(flat_) - 0.5;
		float turned = cityHash(cell) * 6.283;
		in_ += 0.16 * vec2(cos(turned), sin(turned));
		at = vec2(length(in_) / 95.0, atan(in_.y, in_.x) * 0.01 + cityHash(cell + 7.0));
	}
	acrossLean = vec2(dFdx(at.x), dFdy(at.x));
	float pa = max(length(acrossLean), 0.3 * px), own = vSeed * 40.0;
	float locks = strands(vec2(at.x * 170.0 + own, at.y * 9.0), pa * 170.0);
	float mid = strands(vec2(at.x * 430.0, at.y * 14.0 + own), pa * 300.0);
	float fine = strands(vec2(at.x * 1700.0, at.y * 30.0), pa * 1700.0);
	float metres = vLock.y * 0.03;
	float full = smoothstep(${EDGE.from.toFixed(4)}, ${EDGE.to.toFixed(4)}, metres + 0.007 * locks);
	covered = clamp((full * 2.1 - 0.75 + 1.3 * mid + 1.1 * fine) * 1.6, 0.0, 1.0);
	if (covered < 0.12) discard;
	standsOut = locks * 0.0008 + mid * 0.0004;
	bends = 0.3 * locks + 0.3 * mid;
	lets = 0.7 * vShade;
	hairy = 1.0;
	skyHere = vShade;
	// Its inside, behind the neck, gets hardly any light.
	if (!gl_FrontFacing) skyHere *= 0.7;
	return greyed(hair, mid + fine) * (0.8 + 0.6 * mid + 0.4 * fine + (flow == 1 ? 0.6 : 0.25) * locks) * mix(0.5, 1.0, vShade) + 0.004;
}
/** One curl: strands wound to an open ring. */
vec3 curlPaint(vec3 hair, float id, float px) {
	int kind = int(id) / 32;
	float wide = kind == 0 ? ${wide[0]} : kind == 1 ? ${wide[1]} : kind == 2 ? ${wide[2]} : ${wide[3]};
	vec2 c = vec2(vLock.x, vLock.y) * 2.0 - 1.0;
	float rho = length(c), turn = atan(c.y, c.x), own = fract(id * 0.61803 + vSeed * 3.7);
	float far = rho * wide * 0.5 + 0.0004 * sin(turn * 3.0 + id);
	acrossLean = vec2(dFdx(far), dFdy(far));
	float pr = max(length(acrossLean), 0.3 * px);
	float locks = strands(vec2(far * 420.0 + id * 3.1, turn * 0.7 + own * 9.0), pr * 420.0);
	float mid = strands(vec2(far * 950.0 + id, turn * 0.9), pr * 800.0);
	float fine = strands(vec2(far * 2300.0, turn * 1.3 + id), pr * 2300.0);
	// It is open on one side, where it goes on under the next.
	float gap = smoothstep(-1.0, -0.6, cos(turn - own * 6.283) + 0.8 * locks);
	float full = smoothstep(0.98, 0.62, rho + 0.3 * locks) * mix(0.35, 1.0, smoothstep(0.12, 0.4, rho + 0.2 * mid)) * mix(0.4, 1.0, gap);
	covered = clamp((full * 1.6 - 0.5 + 0.9 * locks + 0.8 * mid + 0.6 * fine) * 2.2, 0.0, 1.0);
	if (covered < 0.12) discard;
	vec2 across = vec2(vLock.w, -vLock.z);
	runs = (c.x * vLock.zw - c.y * across) / max(rho, 0.05);
	standsOut = locks * 0.0012 + mid * 0.0005;
	hairy = 1.0;
	skyHere = mix(0.35, 1.0, vShade);
	lets = 0.7 * vShade;
	bends = 0.4 * locks + 0.4 * mid;
	return greyed(hair, mid + fine) * (0.85 + 0.15 * (own - 0.5) + 0.35 * locks + 0.5 * mid + 0.7 * fine) * mix(0.72, 1.06, smoothstep(0.1, 0.6, rho)) * mix(0.5, 1.0, vShade) + 0.008 * vShade;
}
/** One tuft: across it \`vLock.x\`, from its root to its tip \`vLock.y\`, which way it runs \`vLock.zw\`. */
vec3 lockPaint(vec3 hair, vec3 r, float px) {
	runs = vLock.zw;
	if ((vCode / ${STRAND.under}) % 2 == 1) {
		int more = vCode / ${STRAND.id} - ${CURLS};
		bool curl = (vCode / ${STRAND.width}) % 4 == 1 && more >= 0;
		return curl ? curlPaint(hair, float(more), px) : underPaint(hair, r, px);
	}
	int kind = (vCode / ${STRAND.width}) % 4;
	float wide = kind == 0 ? ${wide[0]} : kind == 1 ? ${wide[1]} : kind == 2 ? ${wide[2]} : ${wide[3]};
	float u = vLock.x, v = vLock.y, id = float(vCode / ${STRAND.id});
	float own = fract(id * 0.61803 + vSeed * 3.7), other = fract(id * 0.7549 + vSeed * 9.1);
	acrossLean = vec2(dFdx(u), dFdy(u));
	float pu = max(length(acrossLean), 1e-5), many = wide / 0.0024;
	// Strands never run quite side by side.
	float at = u + 0.16 * (cityNoise(vec2(v * 2.6 + id * 1.7, own * 50.0)) - 0.5);
	float locks = strands(vec2(at * many * 0.45 + id * 5.3, v * 1.2 + own * 7.0), pu * many * 0.45);
	float mid = strands(vec2(at * many + id * 9.1, v * 1.8 + id), pu * many * 0.6);
	float fine = strands(vec2(at * many * 2.7, v * 2.7 + id * 2.0), pu * many * 2.7 * 0.6);
	float hairs = strands(vec2(at * many * 6.3 + id, v * 4.0), pu * many * 4.0);
	float edge = 1.0 - abs(2.0 * u - 1.0), begins = kind > 1 ? 0.075 : 0.16;
	// At its root it keeps together: a strand off its edge there is a line across the forehead.
	float loose = smoothstep(0.05, 0.4, v);
	float full = smoothstep(0.0, 0.6, edge + mix(0.12, 0.42, loose) * locks + mix(0.12, 0.3, loose) * mid) * smoothstep(1.02, 0.5 + 0.5 * locks + 0.35 * mid, v) * smoothstep(0.0, 1.0, v / begins + 0.5 * locks + 0.4 * mid);
	// A flat strip seen from its edge would be a wire against the sky.
	vec3 level_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));
	full *= smoothstep(-0.06, 0.2, abs(dot(level_, normalize(vViewPosition))) / max(length(level_), 1e-12));
	covered = clamp((full * 1.45 - 0.42 + (0.85 * locks + 0.8 * mid) * mix(0.55, 1.0, max(loose, full)) + 0.6 * fine + 0.5 * hairs) * 2.2, 0.0, 1.0);
	if (covered < 0.12) discard;
	standsOut = locks * 0.0012 + mid * 0.0004 + fine * 0.0002;
	hairy = 1.0;
	skyHere = mix(0.35, 1.0, vShade);
	lets = (1.0 - 0.6 * edge) * vShade;
	bends = 0.3 * locks + 0.3 * mid + 0.3 * fine + 0.3 * hairs;
	float broad = smoothstep(0.007, 0.018, wide);
	float tone = 1.0 + mix(0.04, 0.2, broad) * (own - 0.5) + 0.2 * locks + 0.45 * mid + 0.7 * fine + 0.7 * hairs;
	vec3 c = greyed(hair, mid + fine + 0.5 * broad * (own - 0.5)) * tone * mix(mix(0.95, 0.78, broad), mix(1.02, 1.08, broad), smoothstep(0.0, 0.6, v));
	c *= mix(vec3(1.0), vec3(1.1, 1.0, 0.88), 0.5 * other * smoothstep(0.2, 0.9, v));
	return c * mix(0.5, 1.0, vShade) + 0.009 * vShade;
}
/** Hair as it comes out of the skin: single strokes first, then more, then all of it. */
vec3 rooted(vec3 c, vec3 r, vec3 hair, float scalp, bool man, float px) {
	float round_ = atan(r.x, -r.z) * 0.09, near = 1.0 - smoothstep(0.0006, 0.002, px);
	float uneven = 0.011 * (cityNoise(vec2(round_ * 60.0 + vSeed * 30.0, 3.0)) - 0.5) + 0.005 * (cityNoise(vec2(round_ * 260.0, vSeed * 70.0)) - 0.5);
	float in_ = (scalp - 0.5) * 0.12 + uneven;
	// Before the ears it goes on: with men to the middle of the ear, with others as a down.
	float ends = man ? mix(1.636, 1.655, fract(vSeed * 41.3)) : 1.664;
	float burn = min(min(r.z + 0.04 - 0.35 * max(1.69 - r.y, 0.0), 1.2 * (r.y - ends)), 4.0 * (-0.011 - r.z)) + uneven;
	burn = min(burn, 0.02 * smoothstep(0.045, 0.058, abs(r.x)) - 0.004);
	float grows = max(smoothstep(-0.004, ${(EDGE.skin - 0.004).toFixed(4)}, in_), (man ? 0.72 : 0.2) * smoothstep(-0.003, 0.012, burn));
	if (grows <= 0.0) return c;
	vec2 at = vec2(round_ + 0.004 * (cityNoise(vec2(round_ * 150.0, r.y * 90.0)) - 0.5), length(vec2(r.y, r.z)));
	float single = 0.6 * strands(vec2(at.x * 1500.0, r.y * 95.0 - r.z * 60.0), px * 800.0) + strands(vec2(at.x * 560.0, r.y * 60.0 - r.z * 50.0), px * 330.0);
	float full = clamp(grows * 1.9 - 0.55 + 1.5 * single * (1.0 - 0.5 * grows), 0.0, 1.0) * smoothstep(0.0, 0.12, grows);
	gloss = mix(gloss, 0.75, full);
	fleshy *= 1.0 - full;
	return mix(c, hair * (0.75 + 0.5 * single * near) + 0.003, 0.94 * full);
}
`;

/** Light on strands: a narrow pale band, a broad one in the colour of the hair, both broken up from
 * tuft to tuft, and what shines through at the rim when the sun is behind. */
export const STRANDS_LIGHT = /* glsl */ `
	if (hairy > 0.5 && isTuft()) {
		vec3 level = cross(upHere, normal);
		level /= max(length(level), 1e-4);
		vec3 strand = normalize(runs.x * level + runs.y * cross(normal, level) + 1e-5);
		vec3 seen = normalize(vViewPosition);
		float tuft = fract(float(vCode / ${STRAND.id}) * 0.61803 + vSeed * 3.7) - 0.5;
		strand = normalize(strand + normal * (0.2 * tuft + bends));
		vec3 through = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), 0.02);
		#if NUM_DIR_LIGHTS > 0
			vec3 to_ = directLight.direction, half_ = normalize(seen + to_);
			float a_ = dot(normalize(strand - 0.07 * normal), half_), b_ = dot(normalize(strand + 0.14 * normal), half_);
			float faces = smoothstep(-0.15, 0.6, dot(normal, to_));
			float narrow = pow(max(1.0 - a_ * a_, 0.0), 70.0), broad = pow(max(1.0 - b_ * b_, 0.0), 11.0);
			// Light goes on through hair: its shaded side is never black.
			float falls = dot(normal, to_);
			reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * 0.3183 * skyHere * max((falls + 0.45) / 1.45 - max(falls, 0.0), 0.0);
			// Through the middle of a head no sun comes, only through its thin rim.
			float behind = pow(max(dot(-seen, to_), 0.0), 5.0), rim = pow(1.0 - min(abs(dot(normal, seen)), 1.0), 2.5);
			reflectedLight.directSpecular = directLight.color * skyHere * (faces * (0.02 * narrow + 0.16 * broad * (diffuseColor.rgb + 0.01))
				+ behind * lets * mix(0.05, 0.42, rim) * through * (diffuseColor.rgb + 0.02));
		#endif
		float up_ = dot(normalize(strand + 0.08 * normal), normalize(seen + upHere));
		reflectedLight.indirectSpecular = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02))
			* ((diffuseColor.rgb + 0.01) * 0.45 * pow(max(1.0 - up_ * up_, 0.0), 7.0) + 0.022 * pow(max(1.0 - up_ * up_, 0.0), 24.0));
	} else`;
