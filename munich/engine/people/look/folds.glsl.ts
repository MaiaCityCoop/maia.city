// How cloth lies: the fold maps of folds.ts read at a point of the standing body, the straight
// state blended into the bent one as the joint bends, turned into a lean of the light.
import { CLIMB, DEEP, FOLDS, type FoldName, SPAN, TURN } from './folds';

const layer = (name: FoldName) => `${FOLDS.indexOf(name)}.0`;
const span = ([a, b]: readonly [number, number]) => `vec2(${a}, ${(b - a).toFixed(4)})`;
/** Which part of the clothes a point is on, and what the fallen cloth did there. */
export const FOLDING = /* glsl */ `
uniform highp sampler2DArray uFolds;
/** The trunk and its skirts carry a mark; what else has the top's colour are sleeves. */
bool sleeveHere() { return vLimb.x > 0.5 && vLimb.x < 1.5 && (vCode / 4) % 2 == 0 && (vPaint < 2.5 || vPaint > 3.9); }
bool trouserHere() { return vPaint > 2.5 && vPaint < 3.9 && vLimb.x > 1.0 && vCode < 4; }
/** Off the middle of the arm, the leg or the trunk a point belongs to, seen from above. */
vec2 offMiddle(vec3 r, bool arm, bool leg) {
	float side = r.x < 0.0 ? -1.0 : 1.0;
	if (arm) {
		float x = r.y > 1.15 ? 0.183 + (1.43 - r.y) * 0.028 : 0.191 + (1.15 - r.y) * 0.012;
		return vec2(r.x * side - x, r.z - 0.013 + 0.05 * max(1.12 - r.y, 0.0));
	}
	if (leg) return vec2(r.x * side - 0.09, r.z);
	// Every other shirt is the mirror of its neighbour's.
	return vec2(fract(vSeed * 17.3) < 0.5 ? r.x : -r.x, r.z - 0.006);
}
vec4 foldLayer(float layer, vec2 at, vec2 along, vec2 up) {
	return (textureGrad(uFolds, vec3(at, layer), along, up) * 255.0 - 128.0) / 127.0;
}
/** Metres the folds stand out here; how hollow it is, -1 to 1; and the lean of the light. */
float foldsAt(vec3 r, out float hollow) {
	bool arm = sleeveHere(), leg = trouserHere();
	vec2 off = offMiddle(r, arm, leg);
	vec2 offX = dFdx(off), offY = dFdy(off);
	vec2 rise = vec2(dFdx(r.y), dFdy(r.y));
	float wide = max(dot(off, off), 1e-4);
	// The angle changes smoothly even where its number jumps, behind the back.
	vec2 turns = vec2(off.x * offX.y - off.y * offX.x, off.x * offY.y - off.y * offY.x) / (wide * 6.28318531);
	vec2 reach = arm ? ${span(SPAN.arm)} : leg ? ${span(SPAN.leg)} : ${span(SPAN.trunk)};
	vec2 at = vec2(atan(off.x, -off.y) / 6.28318531, clamp((r.y - reach.x) / reach.y, 0.003, 0.997));
	vec2 along = vec2(turns.x, rise.x / reach.y), up = vec2(turns.y, rise.y / reach.y);
	float other = step(0.5, fract(vSeed * 37.7 + (r.x < 0.0 ? 0.5 : 0.0)));
	float straight, bent, bend = smoothstep(0.08, 0.75, vLimb.y);
	if (arm) {
		straight = mix(${layer('sleeveA')}, ${layer('sleeveB')}, other);
		bent = mix(${layer('sleeveBentA')}, ${layer('sleeveBentB')}, other);
	} else if (leg) {
		straight = mix(${layer('legA')}, ${layer('legB')}, other);
		bent = mix(${layer('legBentA')}, ${layer('legBentB')}, other);
	} else {
		bool heavy = vPaint > 11.5 || vLimb.z < 0.5;
		straight = heavy ? ${layer('jacketA')} : vCode % 2 == 1 ? ${layer('shirtB')} : ${layer('shirtA')};
		bent = heavy ? ${layer('jacketBent')} : ${layer('shirtBent')};
		bend = smoothstep(0.004, 0.06, vLimb.y);
	}
	vec4 fold = mix(foldLayer(straight, at, along, up), foldLayer(bent, at, along, up), bend);
	// Linen creases more than knitted cotton, wool less, down hardly.
	float much = (vCode / 32) % 2 == 1 ? 0.35 : 1.0;
	much *= 0.75 + 0.5 * fract(vSeed * 3.3);
	// A skirt has flutes of its own.
	if (!arm && !leg) much *= smoothstep(0.86, 0.96, r.y + ((vCode / 2) % 2 == 1 ? 0.0 : 0.2));
	if (leg) much *= smoothstep(0.95, 0.86, r.y);
	hollow = fold.a * much;
	// Where cloth is pushed together it is steeper than its map, which is drawn on the smooth body.
	vec2 change = fold.gb * vec2(${TURN}, ${CLIMB}) * much * 1.35;
	foldLean = vec2(dot(change, along), dot(change, up));
	return fold.r * ${DEEP} * much;
}
`;
