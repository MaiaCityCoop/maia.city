// What hats are made of: the twill of a cap with its seams, stitches and holes, knitted ribs,
// tweed, plaited straw with a ribbon. Everything finer than the picture fades into its mean.
import { HAT } from '../models/paint';

export const HATS = /* glsl */ `
/** A thread or a seam: 1 in its middle; wider than it is it gets fainter, never thinner than a pixel. */
float seamAt(float off, float wide, float px) {
	float most = max(wide, px);
	return smoothstep(most, 0.3 * most, abs(off)) * wide / most;
}
vec3 knitPaint(vec3 c, vec3 r, float px) {
	float round_ = atan(r.x, 0.006 - r.z), near = 1.0 - smoothstep(0.0008, 0.0022, px);
	// Loops are finer than ribs and go first.
	float loops = 1.0 - smoothstep(0.0005, 0.0013, px);
	// The turned-up brim is ribbed, above it lies plain knitting, loop over loop.
	float line = 1.7 + 0.044 * cos(round_) + 0.012 * step(0.5, fract(vSeed * 13.7));
	float ribbed = smoothstep(0.003, -0.003, r.y - line);
	float rib = 0.5 + 0.5 * cos(round_ * 118.0);
	vec2 loop_ = vec2(round_ * 34.0, r.y * 330.0);
	loop_.y += abs(fract(loop_.x) - 0.5) * 1.5;
	float stitch = (0.5 + 0.5 * cos(6.28318 * loop_.y)) * (0.35 + 0.65 * smoothstep(0.02, 0.2, 0.5 - abs(fract(loop_.x) - 0.5)));
	float wool = (cityNoise(vec2(round_ * 220.0, r.y * 1900.0)) - 0.5) * loops;
	float up = mix(mix(0.45, stitch, loops), rib, ribbed);
	standsOut = near * (mix(0.00045, 0.0011, ribbed) * up + 0.0003 * wool);
	// Some have a stripe or two of another shade.
	float kind = fract(vSeed * 29.3);
	if (kind > 0.72) {
		float band_ = smoothstep(0.0015, 0.0, abs(r.y - line - 0.021) - 0.006);
		c = mix(c, kind > 0.86 ? vec3(0.55, 0.53, 0.49) : c * 0.35 + 0.02, band_);
	}
	c *= mix(1.0, 0.8 + 0.3 * up, near) * (1.0 + 0.2 * wool * near);
	c *= 1.0 - 0.35 * smoothstep(0.004, 0.0, abs(r.y - line)) ;
	clothy = 1.0;
	gloss = 0.95;
	return c;
}
vec3 capCloth(vec3 c, vec3 r, float px, bool peak) {
	float near = 1.0 - smoothstep(0.0004, 0.0014, px), fine = 1.0 - smoothstep(0.00015, 0.0005, px);
	float twill = abs(fract((r.x + r.y * 1.1 - r.z) * 900.0) - 0.5) - 0.25;
	standsOut = 0.00012 * twill * fine;
	c *= (1.0 + 0.25 * twill * fine) * (0.94 + 0.12 * cityNoise(r.xz * 55.0 + r.y * 40.0));
	// Worn caps are paler along their edges.
	float worn = 0.35 * fract(vSeed * 19.1);
	if (peak) {
		float out_ = length(vec2(r.x * 0.62, r.z + 0.012));
		float rows = abs(fract(out_ * 150.0) - 0.5) / 150.0;
		c *= 1.0 - 0.3 * seamAt(rows, 0.0006, px);
		return mix(c, c * 1.3 + 0.03, worn * smoothstep(0.15, 0.17, out_));
	}
	float round_ = atan(r.x, 0.006 - r.z), wide = length(vec2(r.x, r.z - 0.006));
	float sector = round_ / 1.0471976;
	float off = abs(sector - floor(sector + 0.5)) * 1.0471976 * wide;
	float stitched = seamAt(off - 0.0042, 0.0005, px) * step(0.35, fract(r.y * 330.0) + smoothstep(0.0004, 0.0012, px));
	c *= 1.0 - 0.45 * seamAt(off, 0.0009, px);
	c = mix(c, c * 1.35 + 0.02, 0.6 * stitched);
	standsOut -= 0.0009 * smoothstep(0.0028, 0.0, off) * near;
	// A hole for air in every panel, sewn round, and the button on top.
	vec2 hole = vec2((abs(fract(sector) - 0.5)) * 1.0471976 * wide, r.y - 1.752);
	c = mix(c, c * 0.12, (1.0 - smoothstep(0.0013, 0.0019, length(hole))) * near);
	c = mix(c, c * 1.3 + 0.015, smoothstep(0.0008, 0.0002, abs(length(hole) - 0.0028)) * near);
	standsOut += 0.0024 * smoothstep(0.0085, 0.006, wide) * step(1.76, r.y);
	c *= 1.0 - 0.45 * seamAt(wide - 0.0085, 0.001, px) * step(1.76, r.y);
	return c;
}
vec3 tweedPaint(vec3 c, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.0004, 0.0012, px);
	// Herringbone in brown, grey or a dark green, never loud.
	float kind = fract(vSeed * 41.7);
	vec3 wool = kind < 0.4 ? vec3(0.11, 0.092, 0.07) : kind < 0.75 ? vec3(0.09, 0.092, 0.095) : vec3(0.05, 0.062, 0.048);
	vec2 at = vec2(atan(r.x, 0.006 - r.z) * 0.085, length(r.xz) + r.y);
	float turn = abs(fract(at.x * 60.0) - 0.5) * 2.0;
	float bone = 0.5 + 0.5 * sin(6.28318 * (at.y * 250.0 + turn * 2.6));
	float fleck = mix(0.5, cityNoise(at * 900.0), near), cloud = cityNoise(at * 70.0) - 0.5;
	c = mix(wool, c, 0.15) * mix(1.0, 0.7 + 0.55 * bone + 0.3 * (fleck - 0.5), near) * (1.0 + 0.25 * cloud);
	standsOut = near * 0.0002 * (bone + fleck);
	clothy = 1.0;
	gloss = 0.95;
	return c;
}
vec3 strawPaint(vec3 c, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.0007, 0.0024, px);
	float round_ = atan(r.x, 0.006 - r.z), wide = length(vec2(r.x, r.z - 0.006));
	bool isBrim = wide > 0.104 || r.y < 1.705;
	// The ribbon round the crown has the wearer's own colour.
	if (!isBrim && r.y < 1.738 + 0.004 * cos(round_)) {
		float ribs = abs(fract(r.y * 700.0) - 0.5);
		standsOut = 0.00012 * ribs * near;
		gloss = 0.5;
		return c * (0.9 + 0.2 * ribs * near);
	}
	float row_ = (isBrim ? wide : r.y * 0.8 - wide * 0.6) * 210.0;
	float lean = fract(row_) - 0.5, plait = round_ * 95.0;
	float weave = sin(plait * 1.0 + lean * 5.0 * sign(fract(floor(row_) * 0.5) - 0.25));
	float light = cityHash(vec2(floor(row_), floor(plait * 0.32))) - 0.5;
	standsOut = near * (0.0007 * (1.0 - 4.0 * lean * lean) + 0.0004 * weave);
	vec3 straw = mix(vec3(0.6, 0.43, 0.22), vec3(0.68, 0.56, 0.37), fract(vSeed * 7.7));
	straw *= (1.0 + near * (0.16 * weave + 0.22 * light)) * (1.0 - 0.4 * near * smoothstep(0.32, 0.5, abs(lean)));
	gloss = 0.6;
	return straw;
}
/** All that is worn on a head, by what it says it is made of. */
vec3 hatPaint(vec3 c, vec3 r, float px) {
	skyHere = mix(0.25, 1.0, vShade);
	gloss = 0.86;
	if (vCode == ${HAT.knit}) return knitPaint(c, r, px);
	if (vCode == ${HAT.tweed}) return tweedPaint(c, r, px);
	if (vCode == ${HAT.straw}) return strawPaint(c, r, px);
	return capCloth(c, r, px, vCode == ${HAT.peak});
}
`;
