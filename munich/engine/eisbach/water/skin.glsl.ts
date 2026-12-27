// The colour of the water, point by point: dark glass that shows the wood, milk where air has been
// beaten into it, strings of foam, and the white heap with its grey valleys.
import { bridgeZ } from '../plan';
import { SPAN } from './flow.glsl';

const f = (v: number) => v.toFixed(5);
const over = ([a, b]: readonly [number, number]) => `/ vec2(${f(a)}, ${f(b)})`;

/** Goes before main: what the steps below hand to each other. */
export const SKIN_HEAD = /* glsl */ `
varying vec4 vWave;
varying vec3 vLean;
/** Light the water itself sends back, with air in it, and the bed under it. */
uniform vec3 uBody, uMilk, uBed;
/** x share of the sky's light that reaches the stream, y what a metre of water swallows, z rain. */
uniform vec3 uWell;
/** Mirrored rays beside the middle one, on each side; a phone sends only that one. */
uniform int uRays;
float wCover = 0.0, wGlass = 0.0, wRamp = 0.0, wLip = 0.0, wSpread = 0.0, wFar = 0.0;
vec3 wUp = vec3(0.0, 1.0, 0.0), wFoamUp = vec3(0.0, 1.0, 0.0);

float dropHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
/** Every drop of rain leaves a ring that widens and is gone within a second. */
vec2 rainRings(vec2 at) {
	vec2 sum = vec2(0.0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (4.1 + 1.7 * float(i)) + float(i) * 23.7;
		vec2 cell = floor(p);
		float beat = uTime * (1.1 + 0.4 * dropHash(cell + 2.2)) + dropHash(cell + 9.1) * 7.0;
		float turn = floor(beat), t = beat - turn;
		if (dropHash(cell + turn * 3.7) > uWell.z) continue;
		vec2 d = fract(p) - 0.5 - 0.3 * (vec2(dropHash(cell + turn), dropHash(cell - turn)) - 0.5);
		float r = length(d), front = r - t * 0.34;
		sum += d / max(r, 0.01) * sin(front * 60.0) * exp(-front * front * 700.0) * (1.0 - t) * 0.4;
	}
	return sum;
}
/** One layer of ripples that the stream carries: how it leans along and across, in metres. */
vec2 ripple(vec2 p, vec2 span, float speed, float beat, float own, float smooth_) {
	Turn t = turnOf(p, speed, beat, own);
	return lean2(texture2D(tLean, t.a / span, smooth_).xy, texture2D(tLean, t.b / span, smooth_).xy, t.share);
}
/** Ripples in xy, and in z the mean square of those too fine to be seen from here. */
vec3 ripplesAt(vec2 p, float s, float speed, float own, float pixel, float fields) {
	float ramp = wGlass, after = smoothstep(1.5, 6.0, s) * (1.0 - 0.45 * smoothstep(12.0, 40.0, s));
	// Folds a forearm long carry the lights; finer ones only blur what is mirrored.
	float wide = mix(mix(0.3, 0.15, ramp), 0.36, after) * mix(0.55, 1.45, fields);
	// High water spatters the ramp, low water draws it out into long folds.
	float high = min(uStand.x, 1.0);
	float fine = mix(mix(mix(0.006, 0.014, high), mix(0.035, 0.085, high), ramp), 0.12, after);
	float pulled = 0.055 * ramp * (1.0 - 0.85 * high) + 0.012 * (1.0 - after);
	vec2 lean = ripple(p, vec2(4.3, 3.1), speed, 1.7, own, mix(mix(2.8, 1.8, ramp), 1.3, after)) * wide;
	lean += ripple(p + 5.0, vec2(2.7, 2.0), speed, 1.1, own + 0.4, 2.0) * fine;
	// Before the ramp short folds lie across the stream, where it is held back.
	lean += ripple(p + 3.0, vec2(1.7, 3.4), speed * 0.7, 1.3, own + 0.2, 2.2) * mix(0.06, 0.13, high) * (1.0 - after) * (1.0 - 0.8 * ramp) * vec2(1.1, 0.4);
	lean += ripple(p + 9.0, vec2(5.5, 1.5), speed, 0.9, own + 0.7, 1.6) * pulled * vec2(0.2, 1.1);
	float lostWide = smoothstep(0.03, 0.3, pixel), lostFine = smoothstep(0.006, 0.07, pixel);
	return vec3(lean, wide * wide * lostWide + (fine * fine + pulled * pulled) * (0.4 + lostFine));
}
`;

/** After the plain colour: works out what lies here and mixes its colour. */
export const SKIN_COLOUR = /* glsl */ `
	vec2 p = toStream(vCity.xz);
	float s = behindCrest(p), speed = vWave.z, own = ownTime(p);
	vec2 step_ = fwidth(vCity.xz);
	float pixel = 0.5 * length(step_), pace = paceAt(s, speed);
	// At low water the face is a pane up to the east wall, where the plan has the break.
	float open_ = (1.0 - min(uStand.x, 1.0)) * brokenEast(p.y) * smoothstep(-3.0, -2.2, s) * (1.0 - smoothstep(-0.2, 0.7, s));
	wGlass = max(vWave.y, open_);
	// Lumps, their valleys, and the way they lean.
	Turn t = lumpTurn(p, s, speed, own);
	vec4 one = texture2D(tMatter, lumpAt(t.a)), two = texture2D(tMatter, lumpAt(t.b));
	float lump = even2(one.r, two.r, t.share);
	vec2 bent = lean2(texture2D(tLean, lumpAt(t.a), 1.0).zw, texture2D(tLean, lumpAt(t.b), 1.0).zw, t.share);
	// Strings and lace, drawn out along the stream, with a finer lace in their holes.
	Turn l = turnOf(p, pace, beatAt(s) * 1.2, own + 0.37);
	float string = even2(texture2D(tMatter, l.a ${over(SPAN.lace)}).g, texture2D(tMatter, l.b ${over(SPAN.lace)}).g, l.share);
	vec2 near_ = l.a ${over(SPAN.fine)}, far_ = l.b ${over(SPAN.fine)};
	vec4 three = texture2D(tMatter, near_), four = texture2D(tMatter, far_);
	float thread = even2(three.g, four.g, l.share), curd = even2(three.r, four.r, l.share);
	vec2 curled = lean2(texture2D(tLean, near_, 0.6).zw, texture2D(tLean, far_, 0.6).zw, l.share);
	float grain = mix(two.b, one.b, t.share);
	float fields = textureLod(tMatter, (p - vec2(uTime * 1.3, 0.0)) / vec2(19.0, 7.0), 1.0).a;
	// Coarse lumps decide where the white tears, and the full heap has hardly a hole.
	float broad = even2(texture2D(tMatter, lumpAt(t.a), 2.5).r, texture2D(tMatter, lumpAt(t.b), 2.5).r, t.share);
	float crest_ = even2(texture2D(tMatter, lumpAt(t.a) * 0.37, 3.0).r, texture2D(tMatter, lumpAt(t.b) * 0.37, 3.0).r, t.share);
	// On the tongue the fast stream draws the white out to long strings.
	float before = 1.0 - smoothstep(-3.2, -1.8, s);
	vec2 drawn = vec2(3.7, 0.95);
	string = mix(string, even2(texture2D(tMatter, l.a / drawn).g, texture2D(tMatter, l.b / drawn).g, l.share), before);
	// White lies on the crests, in strings of three sizes, so that no edge is a drawn line.
	// Where there is little of it, it is all strings; where there is much, it goes by the lumps.
	float thick = smoothstep(0.3, 0.8, vWave.x) * (1.0 - 0.7 * smoothstep(2.5, 7.0, s));
	vec4 share = mix(vec4(0.58, 0.22, 0.12, 0.2), vec4(0.3, 0.3, 0.2, 0.3), thick);
	string = 0.5 + 1.42 * (dot(share, vec4(string, thread, broad, crest_)) + 0.14 * mix(0.42, grain, thick) - 0.614);
	// High water comes up the ramp pitted and grey, in patches; at low water it is a pane with lace.
	float foot_ = mix(-2.5, -1.15 - 0.6 * smoothstep(-0.6, 1.4, p.y) - 0.75 * smoothstep(1.2, 3.2, p.y), min(uStand.x, 1.0));
	float pit = wGlass * min(uStand.x, 1.0) * smoothstep(foot_ - 0.4, foot_ + 0.3, s);
	// There its white is spatter, not strings.
	string = mix(string, 0.5 + 1.2 * (grain - 0.42) + 0.35 * (broad - 0.5), 0.85 * pit * (1.0 - thick));
	float torn = 1.2 * (fields - 0.5) + 0.9 * (broad - 0.5);
	float white = clamp(vWave.x + torn * 2.6 * vWave.x * (1.0 - vWave.x), 0.0, 1.0);
	white += mix(0.1, 0.22, min(uStand.x, 1.0)) * smoothstep(0.7, 0.96, white) * (1.0 - 0.8 * smoothstep(2.0, 5.0, s));
	// At high water the foam on the face has no edges.
	// Broken water that crosses the tongue is half drowned: more grey than white.
	float soft = 0.24 + 0.2 * before + min(pixel * 1.6, 0.2) + 0.25 * wGlass * min(uStand.x, 1.0) * (1.0 - vWave.x);
	soft = min(soft, 0.1 + white);
	wCover = smoothstep(1.0 - white - soft, 1.0 - white + soft, string) * smoothstep(0.015, 0.09, white);
	// Air beaten into the water makes it milky far around what is white.
	float carried = smoothstep(-0.2, 1.8, s) * (1.0 - smoothstep(14.0, 46.0, s)) * 0.8;
	float air = clamp(max(smoothstep(0.0, mix(0.7, 0.45, before), vWave.x) * 0.85, carried) + smoothstep(0.12, 0.8, string) * white * 0.6, 0.0, 1.0);
	// The foot of the ramp is a line: there the calm stream becomes a rough grey slope. At high water
	// it runs aslant: a metre before the crest in the west, two and a half where the break begins.
	float blur_ = 1.0 - min(uStand.x, 1.0);
	wRamp = wGlass * smoothstep(foot_ - 0.22 - 0.7 * blur_, foot_ + 0.2 + 0.7 * blur_, s + 0.1 * sin(1.3 * uTime + 1.7 * p.y) + 0.12 * (crest_ - 0.5));
	wLip = wGlass * smoothstep(-1.7, 0.1, s);
	air *= 1.0 - 0.45 * before;
	float deep = max(vWave.w, 0.05);
	vec3 bed = uBed * mix(0.6, 1.4, textureLod(tMatter, p / 3.0, 2.0).a);
	// Clouds of silt and boils from the bed: no stream is of one colour.
	vec3 body = mix(uBody * (0.66 + 0.5 * fields + 0.18 * crest_), bed, exp(-uWell.y * deep * 2.3) * (1.0 - air));
	body = mix(body, uMilk, clamp(max(air * 0.9, wRamp * mix(mix(0.2, 0.52, smoothstep(foot_, foot_ + 1.9, s)), 0.55, pit) + wLip * 0.25), 0.0, 1.0) * mix(0.8, 1.2, lump));
	// It is nearly white towards the west bank and a dark hollow where the break begins.
	float pale = (1.0 - smoothstep(-1.6, 1.6, p.y + 2.6 * (crest_ - 0.5))) * smoothstep(foot_ - 0.2, foot_ + 0.5, s) * (1.0 - 0.75 * smoothstep(-1.0, -0.1, s));
	vec3 pitted = mix(vec3(0.27, 0.3, 0.265), vec3(0.74, 0.77, 0.76), pale) * (0.72 + 0.2 * lump + 0.2 * thread + 0.2 * grain)
		+ 0.12 * smoothstep(0.6, 0.95, grain) * (1.0 - smoothstep(0.01, 0.03, pixel));
	body = mix(body, pitted, 0.8 * pit * wRamp);
	// Foam: bright where it stands up, blue-grey in its valleys, and grainy with drops.
	// Close by one sees into it, and the grains are no longer what makes it white.
	float close = 1.0 - smoothstep(0.003, 0.011, pixel);
	grain = mix(grain, 0.42, max(smoothstep(0.006, 0.03, pixel), 0.7 * close));
	// Finer here and coarser there, or it looks like leather.
	grain = 0.42 + (grain - 0.42) * (0.35 + 2.4 * curd * thread);
	// Threads of thrown water catch the light, and between them one sees into the grey.
	float open = smoothstep(0.0, 0.68, broad * 0.3 + lump * 0.15 + curd * 0.35 + thread * 0.2);
	vec3 foam = mix(mix(vec3(0.5, 0.555, 0.5), vec3(0.4, 0.45, 0.41), close), vec3(1.16, 1.165, 1.15), open * mix(open, 1.0, 0.35));
	// Spatter where it breaks, bubbles further down: there the grain is only half as strong.
	foam *= mix(0.64 + 0.96 * grain, 0.86 + 0.44 * grain, smoothstep(0.3, 2.5, s));
	// Low water throws less of it, and one sees into it.
	foam *= mix(0.86, 1.0, min(uStand.x, 1.0));
	// Where the city's own water takes over, it has been clear for a while.
	wFar = smoothstep(22.0, 47.0, s);
	body = mix(body, vec3(0.17, 0.24, 0.2), wFar);
	diffuseColor.rgb = mix(body, foam, wCover * mix(0.8, 1.0, smoothstep(0.2, 0.8, vWave.x)) * (1.0 - 0.18 * smoothstep(2.5, 6.0, s)));
	// Light goes in and out of foam, so its lumps cast hardly a shade under a white sky.
	vec2 raised = 0.7 * vLean.xy + toCity(bent * vec2(0.8, 1.0) * (0.1 + 0.9 * heapAt(s, vWave.x)) + curled * 0.24);
	wFoamUp = normalize(vec3(-raised.x, 1.0, -raised.y));
	vec3 rippled = ripplesAt(p, s, speed, own, pixel, fields);
	vec2 lean = vLean.xy + toCity(rippled.xy * (1.0 - 0.5 * wCover));
	if (uWell.z > 0.0) lean += rainRings(vCity.xz) * (1.0 - smoothstep(0.008, 0.03, pixel));
	wSpread = sqrt(rippled.z + 0.0006 + 0.02 * air + 0.03 * wRamp);
	wUp = normalize(vec3(-lean.x, 1.0, -lean.y));
`;

export const SKIN_ROUGH = 'roughnessFactor = mix(0.2, 0.95, wCover);';

/** What carries the light: foam its lumps, water its whole body, which takes half of what its ripples would give. */
export const SKIN_NORMAL = /* glsl */ `
	normal = normalize((viewMatrix * vec4(mix(normalize(vec3(-0.6 * lean.x, 1.0, -0.6 * lean.y)), wFoamUp, wCover), 0.0)).xyz);
`;

/** After the light: less of it under the crowns, the mirror, the sun's glitter and the lit lip. */
export const SKIN_LIGHT = /* glsl */ `
	{
		vec3 toEye = normalize(cameraPosition - vCity);
		// The edge of a shadow is made of dots, and on white water one sees them: four pixels share.
		vec3 lit_ = reflectedLight.directDiffuse / max(diffuseColor.rgb, 0.002);
		vec2 odd_ = 1.0 - 2.0 * mod(floor(gl_FragCoord.xy), 2.0);
		lit_ += 0.5 * odd_.x * dFdx(lit_);
		lit_ += 0.5 * odd_.y * dFdy(lit_);
		reflectedLight.directDiffuse = max(lit_, 0.0) * max(diffuseColor.rgb, 0.002);
		// Little blue comes down here: the light has been through leaves and off wet stone.
		float dim = dot(reflectedLight.indirectDiffuse, vec3(0.2126, 0.7152, 0.0722));
		reflectedLight.indirectDiffuse = uWell.x * mix(reflectedLight.indirectDiffuse, dim * diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.002) * vec3(1.0, 1.01, 0.96), 0.72);
		float clear = 1.0 - wCover;
		// Sunlight goes into clear water and comes back only in part; foam throws it all back.
		float back_ = mix(mix(0.3, 0.5, wFar), 1.0, wCover);
		vec3 sunny = reflectedLight.directDiffuse * PI / max(diffuseColor.rgb, 0.002);
		// The green of deep water is that of a grey day; in the sun it turns towards jade.
		reflectedLight.directDiffuse *= back_ * mix(vec3(0.88, 1.0, 1.4), vec3(1.0), max(wCover, wFar));
		float facing = max(dot(wUp, toEye), 0.03 + 0.4 * toEye.y);
		float shine = 0.02 + 0.98 * pow(1.0 - facing, 5.0) / (1.0 + 6.0 * wSpread);
		vec3 sum = vec3(0.0);
		vec3 from = vec3(vCity.x, vCity.y - STREAM, vCity.z);
		vec2 along = normalize(toEye.xz + 1e-4);
		if (clear > 0.02) {
			for (int i = -uRays; i <= uRays; i++) {
				vec2 lean = wUp.xz / wUp.y + along * float(i) * wSpread * 1.1;
				vec3 way = reflect(-toEye, normalize(vec3(lean.x, 1.0, lean.y)));
				// A ray sent down meets the next wave and goes on from there.
				way.y = abs(way.y) + 0.01;
				sum += gorge(from, normalize(way), 0.02 + wSpread * 0.7);
			}
		}
		// The ramp leans towards the strip of open sky, and spray has pitted it.
		reflectedLight.indirectSpecular = sum / float(2 * uRays + 1) * shine * clear * (1.0 + 1.6 * wRamp);
		if (uNight > 0.0) reflectedLight.directDiffuse += diffuseColor.rgb * lamps(from, mix(vec3(0.0, 1.0, 0.0), wFoamUp, wCover));
		vec3 half_ = normalize(toEye + uSun);
		float a = clamp(0.03 + wSpread * wSpread * 2.0, 0.03, 0.4), nh = max(dot(wUp, half_), 0.0);
		float peak = a * a / (PI * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0));
		float glint = 0.02 + 0.98 * pow(1.0 - max(dot(half_, toEye), 0.0), 5.0);
		reflectedLight.directSpecular = min(sunny * peak * glint * 0.25, vec3(30.0)) * clear;
		// Under the street it is dark: neither sun nor sky gets far into the vault.
		float vault = vCity.z - (${f(bridgeZ(0))} + vCity.x * ${f(bridgeZ(1) - bridgeZ(0))});
		reflectedLight.directDiffuse *= 1.0 - smoothstep(0.2, 1.4, vault);
		reflectedLight.directSpecular *= 1.0 - smoothstep(0.2, 1.4, vault);
		reflectedLight.indirectDiffuse *= 1.0 - 0.92 * smoothstep(-0.5, 6.0, vault);
		reflectedLight.indirectSpecular *= 1.0 - 0.92 * smoothstep(0.0, 4.0, vault);
		// A low sun behind the crest shines through its thin lip.
		float through = pow(max(dot(-toEye, uSun), 0.0), 3.0) * wLip * clear;
		reflectedLight.directDiffuse += sunny * through * vec3(0.1, 0.2, 0.07);
	}
`;
