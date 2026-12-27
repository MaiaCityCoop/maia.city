// Asphalt mended for a hundred years, gravel with thin grass in it, the lawn of the slope, and in
// the weeks of the fair what a hundred thousand people a day let fall.
import { SHEET } from '../look/light';
import { MAP_NEAR } from './plan';

const f = (v: number) => v.toFixed(4);
/** The painted crowd: metres a pixel covers across where it begins, where all of it is there, and
 * the breadth of the square each of them has. Closer by only the figures of ../crowd stand. */
export const THRONG = { from: 0.085, full: 0.155, cell: 0.92 } as const;

export const GROUND_HEAD = /* glsl */ `
uniform sampler2D uField;
uniform vec4 uYear;
uniform float uParty;
uniform float uFull;
float fieldWet;
float fieldRough;
float sheetNoise(vec2 p) { return cityNoise(p) * 0.6 + cityNoise(p * 2.7 + 5.0) * 0.4; }
/** Scraps, one per cell at most: how much of one is here, and its luck. */
vec2 scrap(vec2 at, float size, float share) {
	vec2 q = at / size, cell = floor(q);
	float luck = cityHash(cell + 41.0);
	if (luck > share) return vec2(0.0);
	float turn = 6.28 * cityHash(cell + 7.0);
	vec2 off = fract(q) - 0.3 - 0.4 * vec2(cityHash(cell + 1.0), cityHash(cell + 2.0));
	off = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * off;
	vec2 half_ = vec2(0.12 + 0.16 * cityHash(cell + 3.0), 0.07 + 0.1 * cityHash(cell + 4.0));
	float d = max(abs(off.x) - half_.x, abs(off.y) - half_.y + 0.06 * sin(off.x * 21.0 + luck * 90.0));
	return vec2(1.0 - smoothstep(-0.02, 0.02, d), luck / share);
}
/** The thousands in the lanes beyond the last real figure: a standing body in every cell that is
 * taken, met by following the line of sight up from the ground, heads first. Colour, and how much. */
vec4 throng(vec2 at, vec2 way, float lying, float px, float share, vec2 sun) {
	vec4 got = vec4(0.0);
	float soft = 0.5 * px + 0.02, day = smoothstep(0.02, 0.12, uSun.y);
	sun = normalize(sun + 1e-5);
	for (int k = 5; k > -2; k--) {
		// Below the feet comes the shadow they throw.
		bool shade = k < 0;
		float high = shade ? 0.0 : 0.17 + 0.3 * float(k);
		vec2 q = at + way * high * lying;
		vec2 cell = floor(q / ${f(THRONG.cell)});
		for (int n = 0; n < (shade ? 2 : 1); n++) {
			vec2 own = cell + (n > 0 ? sign(sun) * vec2(step(abs(sun.y), abs(sun.x)), step(abs(sun.x), abs(sun.y))) : vec2(0.0));
			if (cityHash(own + 71.0) > share) continue;
			float a = cityHash(own + 83.0), b = cityHash(own + 97.0), c = cityHash(own + 113.0);
			vec2 off = q - (own + 0.5 + 0.42 * (vec2(a, b) - 0.5)) * ${f(THRONG.cell)};
			if (shade) {
				vec2 lies = off + 0.5 * sun * 0.9;
				float along = dot(lies, sun), across = length(lies - along * sun);
				float dark = (1.0 - smoothstep(0.16 - soft, 0.2 + soft, across)) * (1.0 - smoothstep(0.35, 0.62, abs(along)));
				got.a += (1.0 - got.a) * 0.62 * dark * day;
				continue;
			}
			float r = k == 5 ? 0.12 : k > 2 ? 0.235 : k > 1 ? 0.2 : 0.15;
			float along = dot(off, way), across = length(off - along * way);
			float hit = (1.0 - smoothstep(r - soft, r + soft, across)) * (1.0 - smoothstep(r + 0.15 * lying, r + 0.17 * lying + soft, abs(along)));
			vec3 top = a < 0.3 ? vec3(0.055, 0.06, 0.085) : a < 0.52 ? vec3(0.46, 0.44, 0.4) : a < 0.7 ? vec3(0.13, 0.165, 0.235)
				: a < 0.77 ? vec3(0.27, 0.09, 0.08) : a < 0.87 ? vec3(0.13, 0.165, 0.115) : vec3(0.36, 0.3, 0.2);
			vec3 low = b < 0.45 ? vec3(0.05, 0.06, 0.09) : b < 0.72 ? vec3(0.14, 0.09, 0.05) : b < 0.86 ? vec3(0.3, 0.27, 0.22) : vec3(0.4, 0.23, 0.17);
			vec3 worn = k == 5 ? mix(vec3(0.07, 0.045, 0.03), vec3(0.42, 0.26, 0.18), c * 0.75) : k > 2 ? top : k > 1 ? mix(top, low, 0.5) : low;
			// The side that the sun does not see, and what others shade.
			worn *= (0.62 + 0.5 * smoothstep(-0.9, 0.9, dot(off / r, sun) + 0.3)) * (0.7 + 0.06 * float(k));
			got += (1.0 - got.a) * vec4(worn * hit, hit);
		}
	}
	return got;
}
`;

export const GROUND_COLOUR = /* glsl */ `
	vec2 at = wiesnAt(vCity.xz);
	float offEdge = offWiesn(at);
	bool hill = onWiesnHill(at, 0.0);
	if (uWiesnThere > 0.5 ? !(offEdge < 0.4 || hill) : offEdge > 0.0 && !hill) discard;
	vec4 plan = (0.5 - texture2D(uField, (at - vec2(${f(SHEET.a)}, ${f(SHEET.b)})) / vec2(${f(SHEET.wide)}, ${f(SHEET.long)}))) * ${f(2 * MAP_NEAR)};
	float px = max(length(dFdx(at)), length(dFdy(at)));
	float broad = sheetNoise(at * 0.045), mid = sheetNoise(at * 0.31 + 3.0), fine = sheetNoise(at * 2.3);
	float rag = (mid - 0.5) * 2.2 + (fine - 0.5) * 0.8;
	float soft = max(px, 0.05);
	float tar = 1.0 - smoothstep(-soft, soft, plan.r + rag * 0.35);
	float pad = 1.0 - smoothstep(-1.2, 1.2, plan.g + rag);
	float slope = smoothstep(-2.5, 1.0, offEdge + rag);
	float stone = (1.0 - smoothstep(-soft, soft, plan.a + rag * 0.12)) * step(at.x, -140.0);

	// Tar: patches of other years, seams along the lane, gum trodden flat.
	vec3 road = diffuseColor.rgb * vec3(1.1, 1.04, 0.96) * (0.95 + 0.16 * mid);
	vec2 patchCell = floor(vec2(at.x / 6.5 + 0.4 * floor(at.y / 23.0), at.y / 23.0));
	road *= 0.92 + 0.15 * cityHash(patchCell);
	float joint = min(abs(fract(at.x / 6.5 + 0.4 * floor(at.y / 23.0)) - 0.5), 1.0);
	road *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.006 + px * 0.15, 0.5 - joint)) * (1.0 - smoothstep(0.04, 0.2, px));
	vec2 gum = scrap(at, 0.17, 0.3);
	road *= 1.0 - 0.42 * gum.x * (1.0 - smoothstep(0.01, 0.06, px)) * step(0.6, gum.y);
	road *= 1.0 - 0.14 * smoothstep(0.62, 0.85, sheetNoise(at * 0.9 + 9.0)) * (1.0 - smoothstep(0.1, 0.5, px));

	// Gravel: pale stones in grey dust, puddles' beds darker, blades between them where nobody walks.
	vec3 dust = mix(vec3(0.225, 0.215, 0.2), vec3(0.335, 0.322, 0.3), mid) * (0.82 + 0.3 * broad);
	float grain = cityNoise(at * 26.0) * 0.6 + cityNoise(at * 61.0) * 0.4;
	dust *= mix(1.0, 0.62 + 0.76 * grain, 1.0 - smoothstep(0.015, 0.07, px));
	vec3 grass = uYear.rgb * (0.55 + 0.9 * mix(0.5, cityNoise(at * 19.0) * 0.6 + cityNoise(at * 47.0) * 0.4, 1.0 - smoothstep(0.02, 0.1, px)));
	grass *= 0.8 + 0.42 * mid;
	float thin = smoothstep(0.42, 0.7, broad * 0.75 + mid * 0.35 + fine * 0.12) * (1.0 - 0.85 * pad) * (1.0 - 0.75 * uParty);
	vec3 ground = mix(dust, mix(dust, grass, 0.78), thin);

	// The slope: a lawn with bare earth where people sit and slide.
	vec3 lawn = mix(grass * vec3(0.92, 1.06, 0.7), vec3(0.16, 0.125, 0.08), 0.5 * smoothstep(0.66, 0.86, mid + 0.25 * uParty * (fine - 0.3)));
	ground = mix(ground, lawn, slope);
	vec3 court = vec3(0.36, 0.33, 0.275) * (0.8 + 0.3 * mid) * mix(1.0, 0.7 + 0.6 * grain, 1.0 - smoothstep(0.015, 0.07, px));
	ground = mix(ground, court, stone);
	diffuseColor.rgb = mix(ground, road, tar * (1.0 - slope));

	// Leaves in autumn, and what falls from ten thousand hands: napkins, cups, straw.
	float drift = smoothstep(0.35, 0.75, sheetNoise(at * 0.8 + 21.0));
	vec2 leaf = scrap(at + 3.0, 0.21, uYear.w * (0.12 + 0.5 * drift) * (0.4 + 0.6 * slope));
	vec3 leafHue = mix(vec3(0.33, 0.17, 0.035), vec3(0.16, 0.07, 0.025), leaf.y);
	float gone = smoothstep(0.05, 0.16, px);
	diffuseColor.rgb = mix(diffuseColor.rgb, leafHue, leaf.x * (1.0 - gone));
	if (uParty > 0.0) {
		float edge = 0.12 + 0.5 * smoothstep(-6.0, -0.5, plan.r);
		vec2 paper = scrap(at + 11.0, 0.34, 0.13 * edge * (0.4 + 1.2 * drift));
		vec3 paperHue = paper.y < 0.55 ? vec3(0.62, 0.6, 0.55) : paper.y < 0.75 ? vec3(0.4, 0.27, 0.12) : vec3(0.35, 0.08, 0.06);
		diffuseColor.rgb = mix(diffuseColor.rgb, paperHue, paper.x * (1.0 - gone) * uParty * (1.0 - slope));
		vec2 straw = scrap(at * vec2(1.0, 3.0) + 31.0, 0.13, 0.14 * drift * edge);
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.33, 0.16), straw.x * (1.0 - gone) * uParty * 0.8 * (1.0 - slope));
		// Spilt and trodden: the middle of a lane is darker than its rims.
		diffuseColor.rgb *= 1.0 - 0.14 * uParty * smoothstep(0.45, 0.8, sheetNoise(at * 0.5 + 40.0)) * (1.0 - smoothstep(0.15, 0.6, px));
	}
	float above = smoothstep(0.12, 0.3, -normalize(vCity - cameraPosition).y);
	// Metres that a pixel covers across the line of sight: how small a figure there would be.
	float sight = max(min(length(dFdx(at)), length(dFdy(at))), 1e-4);
	if (uFull * above > 0.0 && sight > ${f(THRONG.from)}) {
		float lane = smoothstep(1.0, -2.5, plan.r) * (0.35 + 0.95 * sheetNoise(at * 0.07 + 60.0));
		float share = 0.62 * lane * uFull * above * (1.0 - slope) * smoothstep(${f(THRONG.from)}, ${f(THRONG.full)}, sight);
		vec2 away = wiesnAt(cameraPosition.xz) - at;
		float flat_ = length(away), lying = flat_ / max(cameraPosition.y - vCity.y, 1.0);
		vec4 seen = throng(at, away / flat_, lying, sight, share, wiesnAt(vCity.xz + uSun.xz) - at);
		// Farther than anybody can be told from the next, or one row from the row behind it, they are
		// one darker, finer grain, the closer the flatter one looks: people hide the ground behind them.
		float deep = sight * length(vec2(1.0, lying));
		float gone_ = max(smoothstep(0.42, 0.95, sight), smoothstep(0.6, 1.7, deep));
		float grain_ = 1.0 + (cityHash(floor(at / 0.8)) - 0.5) * (0.6 - 0.45 * smoothstep(0.8, 2.6, deep));
		float hides = min(1.0 - exp(-share * (0.25 + 0.8 * lying)), 0.8);
		seen = mix(seen, vec4(vec3(0.165, 0.15, 0.143) * grain_, 1.0) * hides, gone_);
		diffuseColor.rgb = diffuseColor.rgb * (1.0 - seen.a) + seen.rgb;
	}
	fieldWet = uWet * (1.0 - slope) * smoothstep(0.3, 0.62, sheetNoise(at * 0.22 + 13.0) + 0.25 * tar);
	fieldRough = mix(0.96, 0.84, tar);
`;

export const GROUND_ROUGH = 'roughnessFactor = min(roughnessFactor, 1.0) * 0.0 + fieldRough;';

/** Water stands in every hollow and shows the lights beyond it, drawn long towards the viewer. */
export const GROUND_SHINE = /* glsl */ `
	roughnessFactor = mix(roughnessFactor, 0.045, fieldWet * (1.0 - cityLying));
	if (fieldWet > 0.01 && uFairOn > 0.01) {
		vec3 away = normalize(vCity - cameraPosition);
		vec2 on = normalize(away.xz + 1e-5);
		float graze = pow(1.0 - clamp(-away.y, 0.0, 1.0), 4.0);
		vec3 mirror = vec3(0.0);
		for (int k = 1; k < 5; k++)
			mirror += fairLight(vec3(vCity.x + on.x * float(k * k) * 1.8, vCity.y + 1.0, vCity.z + on.y * float(k * k) * 1.8), vec3(0.0));
		// Drawn long towards the eye: streaks go by the direction one looks in, broken by the ground.
		float far = distance(vCity.xz, cameraPosition.xz);
		float ripple = 0.45 + 0.75 * cityNoise(vec2(atan(on.y, on.x) * 34.0, far * 0.12)) + 0.35 * cityNoise(vCity.xz * 1.3);
		totalEmissiveRadiance += mirror * 0.085 * ripple * fieldWet * (0.05 + 0.75 * graze);
	}
`;
