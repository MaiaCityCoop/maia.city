// How boats look from near by: varnish over mahogany that a hundred summers of hire have scratched,
// bottom paint with the brown rim of the lake on it, benches sat pale, plastic bleached by the sun.
import { layerOf } from '../../../materials';
import { INK } from './paper';
import { STUFF } from './stuff';

const OAK = layerOf('oak');

export const VERTEX_HEAD = /* glsl */ `
attribute vec3 part;
uniform highp sampler2D uCards;
flat varying float vStuff;
flat varying float vWhose;
flat varying vec4 vPaint;
flat varying vec4 vSecond;
varying float vShade;
varying vec3 vBody;
varying vec2 vGrain;
varying vec3 vEye;
vec4 card(int row) {
	int i = int(getIndirectIndex(gl_DrawID)) * 2 + row;
	return texelFetch(uCards, ivec2(i % 128, i / 128), 0);
}
`;
export const VERTEX = /* glsl */ `
vPaint = card(0);
vSecond = card(1);
vStuff = part.x;
vShade = part.y;
vWhose = fract(part.z + vSecond.w * 0.37);
vGrain = uv;
vBody = transformed;
`;

export const FRAGMENT_HEAD = /* glsl */ `
flat varying float vStuff;
flat varying float vWhose;
/** Colour and number; second colour and which boat of its kind it is. */
flat varying vec4 vPaint;
flat varying vec4 vSecond;
varying float vShade;
varying vec3 vBody;
varying vec2 vGrain;
varying vec3 vEye;
uniform sampler2D uPaper;
${INK}
struct Skin { vec3 colour; float rough; float metal; float coat; float coatRough; vec2 lean; };
Skin skin;
float wear(vec2 at) { return cityNoise(at) * 0.6 + cityNoise(at * 2.7 + 9.1) * 0.4; }
/** Fine scratches along a board, broken off again and again; 1 where one runs. */
float scratches(vec2 at, float seed) {
	float line = cityNoise(vec2(at.x * 1.6 + seed * 71.0, at.y * 210.0));
	float on = cityNoise(vec2(at.x * 5.0 - seed * 33.0, at.y * 24.0));
	return smoothstep(0.8, 0.95, line) * smoothstep(0.5, 0.75, on);
}
/** A piece of photographed wood of its own for every board; x of the place runs along the grain. */
CityPhoto grain(int layer, vec2 at, float metres) {
	vec2 own = at + vec2(vWhose * 7.3, vWhose * 3.1);
	return cityPhoto(layer, own.yx / metres, vec2(1.0));
}
/** The boat's number in black paint, 12 cm high, on both sides of the bow. */
float inkOf(vec3 at, vec2 corner, float side) {
	vec2 p = vec2((corner.x - at.z) * side, at.y - corner.y) / 0.15;
	// The picture jumps from digit to digit, its size on the wood does not.
	vec2 dx = dFdx(p) * vec2(0.095, 0.25), dy = dFdy(p) * vec2(0.095, 0.25);
	float n = floor(vPaint.w + 0.5);
	float two = step(10.0, n);
	float col = floor(p.x + 0.5 + two * 0.5) - two * 0.5;
	if (abs(p.x) > 0.5 + two * 0.5 || p.y < 0.0 || p.y > 1.0) return 0.0;
	float digit = two > 0.5 && col < 0.0 ? floor(n / 10.0) : mod(n, 10.0);
	vec2 cell = vec2((p.x - col) * 0.95 + 0.5, p.y);
	float ink = textureGrad(uPaper, vec2((digit + cell.x) / 10.0, 0.75 + 0.25 * cell.y), dx, dy).r;
	return ink * ink;
}
`;

/** Varnished, painted and bare wood. */
const WOOD = /* glsl */ `
void varnish(float thin) {
	CityPhoto wood = grain(${OAK}, vGrain, 1.0);
	float seed = vSecond.w;
	vec3 deep = mix(vec3(0.102, 0.038, 0.0195), vec3(0.17, 0.07, 0.034), vWhose);
	float tone = photoLight(wood.tone);
	skin.colour = deep * mix(vec3(1.0), vec3(pow(tone, 0.75), pow(tone, 1.0), pow(tone, 1.2)), 0.6);
	// Where shoes, ropes and other boats rub, the varnish is gone and the wood has turned grey.
	float bare = smoothstep(0.62, 0.8, wear(vGrain * vec2(2.2, 9.0) + seed * 13.0) + thin);
	float marks = scratches(vGrain, seed + vWhose);
	skin.colour = mix(skin.colour, vec3(0.19, 0.125, 0.075) * tone, bare * 0.75);
	skin.colour = mix(skin.colour, vec3(0.42, 0.27, 0.13), marks * 0.7);
	skin.rough = mix(0.42, 0.72, bare);
	skin.coat = mix(1.0, 0.05, max(bare, marks));
	// Brushed on by hand: the gloss runs in faint streaks along the plank.
	skin.coatRough = 0.07 + 0.16 * wear(vGrain * vec2(1.4, 40.0)) + 0.14 * wear(vGrain * 6.0);
	skin.lean = wood.lean * mix(0.25, 0.9, bare)
		+ vec2(cityNoise(vGrain * vec2(5.0, 90.0)) - 0.5, 0.0) * 0.05;
}
void bottomPaint(float high) {
	vec3 red = vPaint.rgb * 1.35;
	float old = wear(vBody.zy * vec2(3.0, 9.0) + vSecond.w * 7.0);
	skin.colour = red * (0.8 + 0.4 * old);
	float gone = smoothstep(0.7, 0.8, wear(vGrain * vec2(7.0, 22.0) + vSecond.w * 31.0));
	skin.colour = mix(skin.colour, vec3(0.16, 0.09, 0.05), gone * 0.8);
	// The lake leaves a brown and green rim where the water stands.
	float rim = smoothstep(0.075, 0.0, high + 0.03 * old) * (0.55 + 0.45 * old);
	skin.colour = mix(skin.colour, vec3(0.035, 0.04, 0.016), rim * 0.75);
	skin.rough = 0.5 + 0.25 * gone;
	skin.coat = 0.8 * (1.0 - gone);
	skin.coatRough = 0.13 + 0.2 * old;
	skin.lean = vec2(old - 0.5, cityNoise(vGrain * vec2(12.0, 120.0)) - 0.5) * 0.08;
}
void waterside();
void planks() {
	varnish(0.02 - 0.16 * smoothstep(0.1, 0.3, vBody.y));
	float ink = inkOf(vBody, vec2(2.09, 0.165 + 0.42 * (vBody.z - 1.2)), sign(vBody.x)) * step(0.1, abs(vBody.x));
	ink *= 1.0 - 0.7 * smoothstep(0.6, 0.75, wear(vBody.zy * 40.0 + vSecond.w));
	skin.colour = mix(skin.colour, vec3(0.012, 0.011, 0.01), ink);
	skin.coat *= 1.0 - 0.8 * ink;
	skin.rough = mix(skin.rough, 0.7, ink);
	waterside();
}
/** The seam between two planks holds dirt and shade; near the lake the wood is wet. */
void waterside() {
	// The edge that laps over is knocked bare in places and catches the light.
	float edge = smoothstep(0.011, 0.006, vGrain.y) * smoothstep(0.3, 0.6, wear(vGrain * vec2(3.0, 1.0) + vSecond.w * 5.0));
	skin.colour = mix(skin.colour, skin.colour * 1.5 + vec3(0.05, 0.032, 0.018), edge * step(0.7, vShade));
	skin.colour *= 1.0 - 0.6 * smoothstep(0.004, 0.0, vGrain.y);
	float wet = smoothstep(0.05, 0.015, vBody.y + 0.03 * cityNoise(vBody.zz * 9.0 + uTime * 0.05));
	skin.colour *= 1.0 - 0.4 * wet;
	skin.rough = mix(skin.rough, 0.12, wet);
	skin.coat = max(skin.coat, wet * 0.7);
}
void inside() {
	varnish(0.05);
	float low = smoothstep(0.12, -0.1, vBody.y);
	float dirt = low * (0.4 + 0.6 * wear(vBody.zy * 7.0));
	skin.colour = mix(skin.colour * 0.95, vec3(0.055, 0.045, 0.032), dirt * 0.7);
	skin.coat *= 0.6 * (1.0 - dirt);
	skin.coatRough += 0.1;
	skin.rough = mix(max(skin.rough, 0.58), 0.8, dirt);
}
/** Sat on every day: varnish at the ends, pale and silky in the middle. */
void seat() {
	varnish(-0.2);
	CityPhoto wood = grain(${OAK}, vGrain, 1.0);
	float sat = smoothstep(0.55, 0.15, abs(vBody.x) + 0.25 * (wear(vBody.xz * 6.0) - 0.5));
	sat *= smoothstep(0.3, 0.9, normalize(vUpward).y);
	vec3 pale = vec3(0.27, 0.155, 0.08) * mix(vec3(1.0), wood.tone, 0.65);
	skin.colour = mix(skin.colour, pale, sat * 0.8);
	skin.rough = mix(skin.rough, 0.5, sat);
	skin.coat *= 1.0 - 0.75 * sat;
	skin.lean = mix(skin.lean, wood.lean * 0.25, sat);
}
void floorboards() {
	CityPhoto wood = grain(${OAK}, vGrain, 2.0);
	float worn = wear(vBody.xz * vec2(9.0, 3.0));
	skin.colour = mix(vec3(0.1, 0.082, 0.06), vec3(0.2, 0.165, 0.125), worn) * wood.tone;
	float wet = smoothstep(0.42, 0.62, cityNoise(vBody.xz * vec2(5.0, 3.0) + vSecond.w * 9.0));
	skin.colour *= 1.0 - 0.45 * wet;
	skin.rough = mix(0.82, 0.3, wet);
	skin.coat = 0.0;
	skin.lean = wood.lean * 0.9;
}
void rail() {
	varnish(-0.02);
	// Knocks from the jetty: chips along the outer edge.
	// Varnish breaks off along the fibres, so no chip has a round edge.
	float fibres = cityNoise(vGrain * vec2(26.0, 460.0) + vSecond.w * 5.0);
	float chip = smoothstep(0.6, 0.7, wear(vGrain * vec2(9.0, 110.0) + vSecond.w * 17.0) * 0.72 + fibres * 0.3);
	float tone = 0.7 + 0.6 * cityNoise(vGrain * vec2(9.0, 200.0));
	skin.colour = mix(skin.colour * 0.9, vec3(0.2, 0.122, 0.066) * tone, chip * 0.62);
	skin.coat *= 0.55 * (1.0 - chip);
	skin.rough = mix(skin.rough, 0.62, 0.6);
}
/** Paint and dark wood as on the planks beside it, and on top a sleeve of sheet metal against knocks:
 * black on most boats, bare aluminium on every third. */
void stem() {
	float sleeve = step(0.61, vBody.y);
	if (vBody.y < 0.34) { bottomPaint(vBody.y); return; }
	varnish(0.05);
	skin.colour *= mix(0.65, 1.0, sleeve);
	float chip = smoothstep(0.68, 0.76, wear(vBody.xy * 60.0 + vBody.zz * 20.0));
	float bare = step(0.66, fract(vSecond.w * 7.0 + 0.4));
	vec3 metal = mix(vec3(0.012, 0.011, 0.011), vec3(0.5, 0.49, 0.47), bare);
	skin.colour = mix(skin.colour, mix(metal, skin.colour * 1.5, chip * (1.0 - bare)), sleeve);
	skin.metal = sleeve * bare * 0.7;
	skin.rough = mix(skin.rough, 0.42, sleeve);
	skin.coat *= 1.0 - sleeve;
}
/** Silver from sun and rain: the photograph gives the grain, long cracks run along the board. */
void weatherwood(vec3 colour, float metres) {
	CityPhoto wood = grain(${OAK}, vGrain, metres);
	float tone = clamp(photoLight(wood.tone), 0.45, 1.5);
	float near = 1.0 - smoothstep(0.004, 0.02, fwidth(vGrain.y));
	vec2 at = vGrain + vWhose * vec2(17.0, 5.0);
	float crack = smoothstep(0.78, 0.9, cityNoise(at * vec2(1.7, 95.0)))
		* smoothstep(0.45, 0.7, cityNoise(at * vec2(2.3, 11.0) + 4.0));
	float fibre = cityNoise(at * vec2(5.0, 260.0)) - 0.5;
	skin.colour = colour * mix(0.78, 1.2, vWhose) * mix(1.0, tone, 0.6) * (1.0 + 0.3 * fibre * near);
	// Far off, cracks finer than a pixel are only a darker board.
	float fine = 1.0 - smoothstep(0.003, 0.009, fwidth(vGrain.y));
	skin.colour *= 1.0 - mix(0.05, 0.7 * crack, fine);
	// Feet wear the middle pale and brown, moss and dirt keep to the ends.
	skin.colour *= mix(vec3(0.82, 0.85, 0.8), vec3(1.1, 1.06, 1.0), wear(vBody.xz * 1.3));
	skin.rough = 0.9;
	skin.coat = 0.0;
	skin.lean = wood.lean * 0.5 + vec2(0.0, fibre * 0.12 * near);
}
`;

/** Everything else: iron, rope, leather, water in the bilge, plastic, the hut. */
const REST = /* glsl */ `
void iron() {
	float rust = smoothstep(0.55, 0.75, wear(vBody.zy * 45.0 + vBody.xx * 31.0 + vSecond.w * 5.0));
	skin.colour = mix(vec3(0.22, 0.215, 0.21), vec3(0.13, 0.05, 0.02), rust * 0.7);
	skin.metal = 1.0 - rust;
	skin.rough = mix(0.42, 0.85, rust);
	skin.coat = 0.0;
}
void ropeSkin() {
	// Three strands laid to the right.
	float lay = fract(vGrain.x / 0.03 + vGrain.y / 0.05 * 1.5);
	float strand = 1.0 - pow(abs(lay * 2.0 - 1.0), 2.0);
	skin.colour = mix(vec3(0.16, 0.12, 0.075), vec3(0.42, 0.35, 0.24), strand) * (0.8 + 0.4 * wear(vGrain * 50.0));
	skin.rough = 0.95;
	skin.coat = 0.0;
	skin.lean = vec2(lay - 0.5) * 0.6;
}
void oar() {
	CityPhoto wood = grain(${OAK}, vGrain, 1.4);
	skin.colour = vec3(0.33, 0.215, 0.115) * mix(vec3(1.0), wood.tone, 0.55);
	float bare = smoothstep(0.55, 0.75, wear(vGrain * vec2(3.0, 20.0) + vWhose * 9.0));
	skin.colour = mix(skin.colour, vec3(0.3, 0.24, 0.17) * photoLight(wood.tone), bare * 0.6);
	float wet = smoothstep(-0.95, -1.2, vBody.x) * vSecond.x;
	skin.colour *= 1.0 - 0.45 * wet;
	skin.rough = mix(mix(0.45, 0.75, bare), 0.15, wet);
	skin.coat = mix(0.4 * (1.0 - bare), 0.8, wet);
	skin.coatRough = 0.2;
	skin.lean = wood.lean * 0.16;
}
void bilge() {
	float a = uTime * 0.9 + vSecond.w * 40.0;
	skin.colour = vec3(0.022, 0.02, 0.011) * (0.7 + 0.6 * wear(vBody.xz * 5.0));
	skin.rough = 0.05;
	skin.coat = 0.0;
	skin.lean = 0.035 * vec2(sin(vBody.x * 17.0 + a) + sin(vBody.z * 9.0 - a * 1.3), cos(vBody.z * 13.0 + a * 1.1));
}
/** Coloured plastic after years outside: chalky on top, scratched where feet go, dirt in corners. */
void mould(vec3 colour) {
	float up = max(normalize(vUpward).y, 0.0);
	float old = wear(vBody.xz * 3.1 + vBody.yy * 2.0 + vSecond.w * 11.0);
	float grey = dot(colour, vec3(0.3, 0.6, 0.1));
	skin.colour = mix(colour, mix(vec3(grey), vec3(0.6), 0.35), (0.1 + 0.16 * old) * up);
	float mark = scratches(vBody.zx * vec2(1.0, 0.6) + vBody.yy, vSecond.w) + scratches(vBody.xz * vec2(1.3, 0.7), vSecond.w + 0.4);
	skin.colour = mix(skin.colour, skin.colour * 0.6 + 0.12, clamp(mark, 0.0, 1.0) * 0.35);
	float dirt = (1.0 - vShade) * 0.9 + smoothstep(0.62, 0.8, wear(vBody.xz * 8.0 + 3.0)) * 0.25 * up;
	skin.colour = mix(skin.colour, vec3(0.045, 0.04, 0.026), clamp(dirt, 0.0, 0.75) * 0.6);
	float rim = smoothstep(0.1, 0.0, vBody.y + 0.05 * (old - 0.5));
	skin.colour = mix(skin.colour, vec3(0.05, 0.055, 0.02), rim * 0.6);
	skin.rough = 0.38 + 0.3 * old * up;
	skin.coat = 0.35 * (1.0 - 0.6 * old);
	skin.coatRough = 0.16 + 0.2 * old;
	skin.lean = (vec2(cityNoise(vBody.xz * 7.0), cityNoise(vBody.zx * 7.0 + 5.0)) - 0.5) * 0.05;
}
void hut(vec3 colour) {
	CityPhoto wood = grain(${OAK}, vGrain, 2.0);
	float peel = smoothstep(0.7, 0.78, wear(vGrain * vec2(5.0, 18.0) + vWhose * 20.0));
	skin.colour = mix(colour * mix(1.0, photoLight(wood.tone), 0.35), vec3(0.2, 0.17, 0.13), peel * 0.6);
	skin.rough = 0.72;
	skin.coat = 0.0;
	skin.lean = wood.lean * 0.7;
}
void shingle() {
	vec2 cell = vec2(vGrain.x / 0.12, vGrain.y / 0.15);
	float row = floor(cell.y);
	cell.x += cityHash(vec2(row, vWhose)) * 5.0;
	float id = cityHash(vec2(floor(cell.x), row) + vWhose * 77.0);
	vec2 in1 = fract(cell);
	float gap = smoothstep(0.0, 0.07, in1.x) * smoothstep(1.0, 0.93, in1.x) * smoothstep(0.0, 0.12, in1.y);
	// A course lies a little darker or lighter than the next, a single shingle only a shade.
	float course = cityHash(vec2(row, 3.0 + vWhose));
	float tone = 0.4 + 0.14 * course + 0.4 * (id - 0.5) + 0.3 * (wear(vBody.xz * 0.9) - 0.5);
	skin.colour = mix(vec3(0.06, 0.051, 0.036), vec3(0.17, 0.146, 0.106), tone) * mix(0.3, 1.0, gap);
	skin.colour *= 0.86 + 0.24 * smoothstep(0.0, 0.8, in1.y);
	// From the lake the courses are finer than the picture; there only their mean is left.
	float fine = clamp(fwidth(vGrain.y) / 0.15 * 1.6 - 0.2, 0.0, 1.0);
	skin.colour = mix(skin.colour, vec3(0.092, 0.079, 0.057) * (0.75 + 0.5 * wear(vBody.xz * 2.5)), fine);
	float moss = smoothstep(0.6, 0.8, wear(vBody.xz * 1.7 + 4.0));
	skin.colour = mix(skin.colour, vec3(0.05, 0.065, 0.02), moss * 0.6);
	skin.rough = 0.93;
	skin.coat = 0.0;
	skin.lean = (vec2(0.0, (0.5 - in1.y) * 0.5) + vec2(id - 0.5) * 0.12) * (1.0 - fine);
}
void signboard() {
	vec3 ink = inkOf(texture2D(uPaper, vec2(vGrain.x, vGrain.y * 0.75)).r);
	skin.colour = ink * (0.85 + 0.2 * wear(vGrain * 30.0));
	skin.rough = 0.45;
	skin.coat = 0.3;
}
`;

const is = (name: keyof typeof STUFF) => `stuff == ${STUFF[name]}`;
export const COLOUR = /* glsl */ `
int stuff = int(vStuff + 0.5);
skin = Skin(vec3(0.5), 0.6, 0.0, 0.0, 0.1, vec2(0.0));
if (${is('planks')}) planks();
else if (${is('inside')}) inside();
else if (${is('seat')}) seat();
else if (${is('floor')}) floorboards();
else if (${is('rail')}) rail();
else if (${is('stem')}) stem();
else if (${is('iron')}) iron();
else if (${is('rope')}) ropeSkin();
else if (${is('oar')}) oar();
else if (${is('leather')}) { skin.colour = vec3(0.05, 0.026, 0.014) * (0.7 + 0.6 * wear(vGrain * 90.0)); skin.rough = 0.6; }
else if (${is('bilge')}) bilge();
else if (${is('mould')}) mould(vPaint.rgb);
else if (${is('second')}) mould(vSecond.rgb);
else if (${is('under')}) { bottomPaint(vBody.y); waterside(); }
else if (${is('arch')}) {
	mould(vPaint.rgb);
	float ink = inkOf(vBody, vec2(0.52, 0.32), sign(vBody.x)) * step(0.05, abs(vBody.x));
	skin.colour = mix(skin.colour, vec3(0.012), ink * (1.0 - 0.6 * smoothstep(0.62, 0.75, wear(vBody.zy * 50.0))));
}
else if (${is('rubber')}) { skin.colour = vec3(0.018) * (0.8 + 0.7 * wear(vBody.zy * 20.0)); skin.rough = 0.7; }
else if (${is('jetty')}) weatherwood(vec3(0.235, 0.2, 0.158), 1.0);
else if (${is('post')}) {
	weatherwood(vec3(0.2, 0.18, 0.15), 1.0);
	float wet = smoothstep(0.16, 0.02, vCity.y + 20.5 + 0.06 * wear(vBody.xz * 20.0));
	skin.colour = mix(skin.colour, vec3(0.018, 0.024, 0.009), wet * 0.85);
	skin.rough = mix(skin.rough, 0.25, wet);
}
else if (${is('hut')}) hut(vec3(0.33, 0.37, 0.29));
else if (${is('white')}) hut(vec3(0.66, 0.65, 0.6));
else if (${is('shingle')}) shingle();
else if (${is('sign')}) signboard();
else if (${is('dark')}) { skin.colour = vec3(0.012, 0.011, 0.01); skin.rough = 0.8; }
else { skin.colour = mix(vec3(0.62, 0.6, 0.55), vec3(0.42, 0.022, 0.02), step(0.5, fract(vGrain.x / 0.3))) * (0.85 + 0.3 * wear(vGrain * 9.0)); skin.rough = 0.95; }
diffuseColor.rgb = skin.colour;
`;
export const BODIES = WOOD + REST;
