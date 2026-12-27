// Surfaces of a plain station as code: slabs, panels, a ceiling of metal strips. They read the
// place in the room (vRoom), so a pattern never stretches and joints line up from floor to wall.
export const NOISE = /* glsl */ `
float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x),
		mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
}
/** A joint as wide as it is, or as a pixel, but then fainter. */
float joint(float at, float every, float wide) {
	float d = abs(fract(at / every + 0.5) - 0.5) * every;
	float px = fwidth(at);
	return (1.0 - smoothstep(wide, wide + px, d)) * min(1.0, wide * 2.0 / max(px, 1e-4) + 0.25);
}
`;

/** Along a wall whichever way it runs, for joints that are upright everywhere. */
export const ALONG = /* glsl */ `
	vec3 face = normalize(uTurnRoom * inverseTransformDirection(vNormal, viewMatrix));
	float along = dot(vRoom.xz, normalize(vec2(-face.z, face.x) + 1e-5));`;

/** Sawn granite in large slabs: pale, with black and white grains, polished by soles. */
export const GRANITE = {
	head: NOISE,
	paint: /* glsl */ `
	{
		vec2 at = vRoom.xz;
		float lane = floor(at.x / 0.6);
		vec2 slab = vec2(at.x, at.y + 0.45 * mod(lane, 2.0));
		vec2 cell = floor(slab / vec2(0.6, 0.9));
		float tone = 0.86 + 0.28 * dice(cell);
		float px = fwidth(at.x) + fwidth(at.y);
		float fine = dice(floor(at * 420.0)), coarse = dice(floor(at * 170.0 + 9.0));
		float grain = mix(1.0, 0.68 + 0.6 * fine, 1.0 - smoothstep(0.0012, 0.005, px));
		grain *= mix(1.0, coarse > 0.9 ? 0.42 : coarse < 0.1 ? 1.45 : 1.0, 1.0 - smoothstep(0.003, 0.012, px));
		diffuseColor.rgb *= tone * grain * mix(vec3(1.0), vec3(1.04, 1.0, 0.93), dice(cell + 7.0));
		// Where thousands walk it is clean; along the walls it is not.
		diffuseColor.rgb *= 0.84 + 0.28 * cloudy(at * 0.37) * (0.5 + cloudy(at * 1.9));
		vec2 gum = floor(at * 2.2), off = fract(at * 2.2) - 0.5 - 0.7 * (vec2(dice(gum + 3.1), dice(gum + 7.7)) - 0.5);
		float spot = step(0.8, dice(gum)) * smoothstep(0.034, 0.02, length(off * vec2(1.0, 0.7 + 0.6 * dice(gum + 1.3))));
		diffuseColor.rgb *= 1.0 - 0.5 * spot;
		diffuseColor.rgb *= 1.0 - 0.55 * max(joint(at.x, 0.6, 0.0018), joint(slab.y, 0.9, 0.0018));
	}`,
	polish: /* glsl */ `
	{
		// Every slab was polished by itself, so what it mirrors breaks off at its joints.
		float row = floor(vRoom.x / 0.6);
		vec2 cell = floor(vec2(vRoom.x, vRoom.z + 0.45 * mod(row, 2.0)) / vec2(0.6, 0.9));
		roughnessFactor = clamp(roughnessFactor + 0.07 * (dice(cell + 3.7) - 0.5)
			+ 0.05 * (cloudy(vRoom.xz * 0.5) - 0.5) + 0.4 * joint(vRoom.x, 0.6, 0.003), 0.1, 1.0);
	}`
};

/**
 * Lamps in even rows (lamps.ts), each mirrored in polished stone as a long soft streak towards the
 * eye. The picture of the room is taken from one place and only knows their mean.
 */
export const streaks = (
	{ across, along, long }: { across: number; along: number; long: number },
	high: number
) => ({
	head: 'uniform float uCandles;\n',
	paint: /* glsl */ `
	{
		vec3 way = vRoom - uRoomEye;
		float far = length(way);
		way /= far;
		float slant = clamp(-way.y, 0.05, 1.0);
		float path = (${high.toFixed(2)} - vRoom.y) / slant;
		vec2 hit = vRoom.xz + way.xz * path;
		vec2 off = abs(fract(hit / vec2(${across.toFixed(2)}, ${along.toFixed(2)})) - 0.5)
			* vec2(${across.toFixed(2)}, ${along.toFixed(2)});
		// A dull stone smears a lamp sideways a little, and along the way one looks a lot.
		float row = floor(vRoom.x / 0.6);
		float gloss = 0.88 + 0.24 * dice(floor(vec2(vRoom.x, vRoom.z + 0.45 * mod(row, 2.0)) / vec2(0.6, 0.9)) + 3.7);
		float dull = 0.034 * (path + far * 0.5);
		vec2 smear = dull * sqrt(1.0 + way.xz * way.xz * (1.0 / (slant * slant) - 1.0) / max(1.0 - slant * slant, 0.01));
		vec2 size = vec2(0.05, ${(long / 2).toFixed(2)}), soft = sqrt(size * size + smear * smear);
		vec2 lamp = exp(-0.5 * (off * off) / (soft * soft)) * size / soft;
		float mirrored = 0.022 + 0.32 * pow(1.0 - slant, 5.0);
		totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * 5200.0 * uCandles * lamp.x * lamp.y * mirrored * gloss
			* (1.0 - 0.8 * joint(vRoom.x, 0.6, 0.003)) * smoothstep(40.0, 15.0, far);
	}`
});

/** Enamelled sheets behind the tracks: gloss that waves a little, and brake dust from below. */
export const ENAMEL = {
	head: NOISE,
	paint: /* glsl */ `
	{
		// These walls follow the rails, and so nearly the room's own axis: read off it, no joint jumps
		// where a bend is made of flat pieces.
		vec3 face = abs(normalize(uTurnRoom * inverseTransformDirection(vNormal, viewMatrix)));
		float along = face.x > face.z ? vRoom.z : vRoom.x;
		vec2 sheet = vec2(floor(along / 1.25), floor((vRoom.y + 1.1) / 1.2));
		diffuseColor.rgb *= 0.9 + 0.17 * dice(sheet);
		diffuseColor.rgb *= 1.0 - 0.8 * max(joint(along, 1.25, 0.0035), joint(vRoom.y + 1.1, 1.2, 0.0035));
		// Dust climbs from the rails, and water has drawn it down again in thin lines.
		float dust = smoothstep(1.5, -0.9, vRoom.y) * (0.55 + 0.6 * cloudy(vec2(along * 0.7, vRoom.y * 1.3)));
		float run = smoothstep(0.55, 0.85, cloudy(vec2(along * 7.0, vRoom.y * 0.4)));
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.036, 0.03), clamp(0.62 * dust + 0.12 * run, 0.0, 0.85));
	}`,
	polish: /* glsl */ `
	{
		float dull = smoothstep(1.5, -0.9, vRoom.y);
		roughnessFactor = clamp(roughnessFactor + 0.5 * dull + 0.1 * (cloudy(vRoom.xz * 1.5 + vRoom.y) - 0.5), 0.08, 1.0);
	}`
};

/** Upright panels of enamel; `wide` metres from joint to joint. The uv is metres along and up. */
export const PANELS = (wide: number) => ({
	head: NOISE,
	paint: /* glsl */ `
	{
		vec3 face = abs(normalize(uTurnRoom * inverseTransformDirection(vNormal, viewMatrix)));
		float along = face.x > face.z ? vRoom.z : vRoom.x;
		float panel = floor(along / ${wide.toFixed(2)});
		diffuseColor.rgb *= 0.95 + 0.1 * dice(vec2(panel, 4.0));
		float seam = max(joint(along, ${wide.toFixed(2)}, 0.004), joint(vRoom.y - 0.1, 1.25, 0.003));
		diffuseColor.rgb *= 1.0 - 0.5 * seam * step(face.y, 0.5);
		// Dust from the brakes lies on the wall's foot and runs down from the ceiling.
		diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-1.4, 0.55, vRoom.y + 0.25 * cloudy(vec2(along * 1.7, 0.0))));
		diffuseColor.rgb *= 0.92 + 0.12 * cloudy(vec2(along * 2.3, vRoom.y * 0.4));
	}`,
	polish: /* glsl */ `
		roughnessFactor = clamp(roughnessFactor + 0.16 * (cloudy(vRoom.xy * 1.1 + vRoom.z) - 0.4)
			+ 0.5 * (1.0 - smoothstep(-1.3, 0.2, vRoom.y)), 0.1, 1.0);`
});

/** Strips of metal fifteen centimetres wide with a dark gap between them. */
export const CEILING = {
	head: NOISE,
	paint: /* glsl */ `
	{
		float strip = floor(vRoom.x / 0.15);
		diffuseColor.rgb *= 0.93 + 0.1 * dice(vec2(strip, floor(vRoom.z / 4.0)));
		diffuseColor.rgb *= 1.0 - 0.82 * joint(vRoom.x, 0.15, 0.009);
		diffuseColor.rgb *= 1.0 - 0.4 * joint(vRoom.z, 4.0, 0.004);
		diffuseColor.rgb *= 0.88 + 0.16 * cloudy(vRoom.xz * 0.6);
	}`
};

/** The platform's edge: rough concrete, polished by soles. */
export const STEPS = {
	head: NOISE,
	paint: /* glsl */ `
		diffuseColor.rgb *= 0.8 + 0.4 * cloudy(vRoom.xz * 3.0) * (0.7 + 0.6 * dice(floor(vRoom.xz * 220.0)));
		diffuseColor.rgb *= 1.0 - 0.5 * joint(vRoom.z, 1.0, 0.004);`
};

/** Treads and risers of granite: grains, a dull front edge, and dust where the two meet. */
export const TREADS = {
	head: NOISE,
	paint: /* glsl */ `
	{
		vec3 face = abs(normalize(uTurnRoom * inverseTransformDirection(vNormal, viewMatrix)));
		vec2 at = face.y > 0.5 ? vRoom.xz : vec2(vRoom.x + vRoom.z, vRoom.y);
		float px = fwidth(at.x) + fwidth(at.y);
		float fine = dice(floor(at * 420.0)), coarse = dice(floor(at * 170.0 + 9.0));
		diffuseColor.rgb *= mix(1.0, 0.66 + 0.62 * fine, 1.0 - smoothstep(0.0012, 0.005, px));
		diffuseColor.rgb *= mix(1.0, coarse > 0.9 ? 0.45 : coarse < 0.1 ? 1.4 : 1.0, 1.0 - smoothstep(0.003, 0.012, px));
		diffuseColor.rgb *= 0.8 + 0.34 * cloudy(vRoom.xz * 1.7 + vRoom.y * 3.0);
		diffuseColor.rgb *= face.y > 0.5 ? 1.0 : 0.8;
	}`,
	polish: /* glsl */ `
		roughnessFactor = clamp(roughnessFactor + 0.3 * (cloudy(vRoom.xz * 2.3) - 0.5), 0.2, 1.0);`
};

/** Sheets of brushed steel, a seam every metre and a half, dull where shoes have touched them. */
export const BRUSHED = {
	head: NOISE,
	paint: /* glsl */ `
	{
		float along = vRoom.x + vRoom.z;
		diffuseColor.rgb *= 0.93 + 0.1 * cloudy(vec2(along * 1.3, vRoom.y * 90.0));
		diffuseColor.rgb *= 1.0 - 0.45 * joint(along, 1.5, 0.002);
		diffuseColor.rgb *= 0.9 + 0.14 * cloudy(vRoom.xz * 2.7 + vRoom.y * 1.9);
		vec3 face = normalize(uTurnRoom * inverseTransformDirection(vNormal, viewMatrix));
		if (face.y > 0.9) {
			// The plates one steps onto are ribbed, and dark with what soles leave between the ribs.
			vec2 rib = abs(fract(vRoom.xz * vec2(60.0, 9.0)) - 0.5);
			float near = 1.0 - smoothstep(0.15, 0.6, fwidth(vRoom.x) * 60.0 + fwidth(vRoom.z) * 4.0);
			float groove = max(smoothstep(0.2, 0.3, rib.x), smoothstep(0.44, 0.47, rib.y));
			diffuseColor.rgb *= 0.62 * mix(0.8, 1.12 - 0.75 * groove, near) * (0.8 + 0.35 * cloudy(vRoom.xz * 2.1));
		}
	}`,
	polish: /* glsl */ `
		roughnessFactor = clamp(roughnessFactor + 0.2 * (cloudy(vRoom.xz * 2.0 + vRoom.y * 3.0) - 0.4), 0.1, 1.0);`
};
