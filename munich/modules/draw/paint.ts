// How the things of games look, as text for the graphics card: the city's surfaces lie on them in
// real size; paint, rubber, cloth, chalk and the like are formulas. The worker of a game sends it
// along with its first answer, so that a page without a game near need not carry it. It is always
// ours: no module can say a word in it.
import { layerOf, lookOf, type MaterialName } from '../../engine/materials/names';
import { PHOTO_GLSL } from '../../engine/materials/shader';
import { type Material, MATERIALS } from '../door/contract';
import { ROW } from './reel';

type Own = { colour: number; rough: number; metal?: number };
/** Everything that is no photograph, in the order of the contract. */
const OWN: Partial<Record<Material, Own>> = {
	paint: { colour: 0xe8e6df, rough: 0.5 },
	lacquer: { colour: 0x7a1f1a, rough: 0.16 },
	steel: { colour: 0x9b9ea1, rough: 0.38, metal: 1 },
	chrome: { colour: 0xd4d7d9, rough: 0.1, metal: 1 },
	rubber: { colour: 0x2a2a2b, rough: 0.82 },
	plastic: { colour: 0xe9e9e4, rough: 0.36 },
	cloth: { colour: 0x8f8a80, rough: 0.95 },
	leather: { colour: 0x6b4630, rough: 0.55 },
	chalk: { colour: 0xe9e7e0, rough: 0.97 },
	rope: { colour: 0xc9b68f, rough: 0.95 },
	skin: { colour: 0xc99a7c, rough: 0.6 },
	glow: { colour: 0xffe2ad, rough: 0.6 }
};
const FIRST = MATERIALS.indexOf('paint');
const at = (name: Material) => MATERIALS.indexOf(name);
const looks = MATERIALS.map((name, i): Own & { layer: number; metres: number; jump: number[] } => {
	const photo = i < FIRST ? lookOf(name as MaterialName) : undefined;
	const { colour, rough, metal = 0 } = photo ?? OWN[name]!;
	const [layer, metres, jump] = [
		photo ? layerOf(name as MaterialName) : -1,
		photo?.metres,
		photo?.jump
	];
	return { colour, rough, metal, layer, metres: metres ?? 1, jump: [...(jump ?? [1, 1])] };
});
const N = MATERIALS.length;
const list = (kind: string, of: (l: (typeof looks)[number]) => string) =>
	`${kind}[${N}](${looks.map(of).join(', ')})`;
const real = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

const HEAD = /* glsl */ `
uniform highp sampler2D uThings;
const int stuffInk[${N}] = ${list('int', (l) => String(l.colour))};
flat varying int vStuff;
varying float vCord;
varying vec2 vMesh;
varying vec3 vInk;
varying vec3 vOwnAt;
flat varying vec3 vOwnFace;
vec4 thing(int id, int at) {
	int texel = id * ${ROW} + at;
	return texelFetch(uThings, ivec2(texel % 1024, texel / 1024), 0);
}
vec3 inkOf(int c) {
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
`;
const PLACE = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	mat3x4 where = mat3x4(thing(id, 0), thing(id, 1), thing(id, 2));
	vec3 way = unpackNormal(a.w);
	placeNow = vec4(a.xyz, 1.0) * where;
	normalNow = normalize(vec4(way, 0.0) * where);
	vStuff = int(b.y);
	vCord = fract(b.y);
	vMesh = b.zw;
`;
const PAINTED = /* glsl */ `
	int own = int(thing(id, 3).x), ink = own >= 0 ? own : int(b.x);
	vInk = inkOf(ink >= 0 ? ink : stuffInk[vStuff]);
	vOwnAt = a.xyz + fract(float(id) * vec3(0.37, 0.61, 0.83)) * 3.0;
	vOwnFace = way;
`;
/** A net is a sheet with holes; from far off its cords melt into a veil. */
const HOLES = /* glsl */ `
	if (vCord > 0.0) {
		vec2 cell = abs(fract(vMesh) - 0.5), wide = fwidth(vMesh);
		float fine = max(wide.x, wide.y), half_ = max(vCord * 0.5, fine * 0.5);
		float cord = max(smoothstep(0.5 - half_ - fine * 0.5, 0.5 - half_ + fine * 0.5, max(cell.x, cell.y)),
			0.0) * min(1.0, vCord * 0.5 / max(half_, 1e-4) * 1.6);
		if (cord < 0.5 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583))) ) + 0.18) discard;
	}
`;
const SURFACE = /* glsl */ `
uniform float uGlow;
flat varying int vStuff;
varying float vCord;
varying vec2 vMesh;
varying vec3 vInk;
varying vec3 vOwnAt;
flat varying vec3 vOwnFace;
${PHOTO_GLSL}
const int stuffLayer[${N}] = ${list('int', (l) => String(l.layer))};
const vec4 stuffLie[${N}] = ${list('vec4', (l) => `vec4(${[l.metres, l.jump[0]!, l.jump[1]!, l.metal!].map(real)})`)};
const float stuffRough[${N}] = ${list('float', (l) => real(l.rough))};
CityPhoto stuffPhoto;
vec2 stuffAt;
float stuffSheen = 1.0, stuffBump = 0.0;
/** Where on the surface a point lies, in metres: from the shape itself. */
vec2 ownPlace() {
	vec3 n = normalize(vOwnFace);
	vec3 across = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x));
	return vec2(dot(vOwnAt, across), dot(vOwnAt, cross(n, across)));
}
`;
const COLOUR = /* glsl */ `
	${HOLES}
	diffuseColor.rgb = vInk;
	stuffAt = ownPlace();
	float stuffPx = max(length(fwidth(vOwnAt)), 1e-5);
	stuffPhoto = CityPhoto(vec3(1.0), 1.0, vec2(0.0));
	int layer = stuffLayer[vStuff];
	// Every hand leaves something on what it touches, and no coat of paint is even.
	float worn = cityNoise(stuffAt * 7.0) * 0.6 + cityNoise(stuffAt * 31.0) * 0.4;
	if (layer >= 0) {
		stuffPhoto = cityPhoto(layer, stuffAt / stuffLie[vStuff].x, stuffLie[vStuff].yz);
		diffuseColor.rgb *= stuffPhoto.tone;
		stuffSheen = stuffPhoto.rough;
	} else if (vStuff == ${at('cloth')}) {
		vec2 weave = sin(stuffAt * 3500.0);
		float seen = 1.0 - smoothstep(0.0002, 0.0009, stuffPx);
		stuffBump = weave.x * weave.y * 0.00008 * seen;
		diffuseColor.rgb *= (0.9 + 0.2 * worn) * (1.0 + 0.16 * weave.x * weave.y * seen);
	} else if (vStuff == ${at('leather')} || vStuff == ${at('skin')}) {
		float grain = cityNoise(stuffAt * 900.0) * (1.0 - smoothstep(0.0004, 0.002, stuffPx));
		stuffBump = grain * 0.00012;
		diffuseColor.rgb *= 0.84 + 0.2 * worn + 0.12 * grain;
		stuffSheen = 0.85 + 0.3 * worn;
	} else if (vStuff == ${at('rope')}) {
		float twist = sin((vOwnAt.x + vOwnAt.y + vOwnAt.z) * 700.0);
		float seen = 1.0 - smoothstep(0.001, 0.004, stuffPx);
		diffuseColor.rgb *= 0.9 + 0.2 * worn + 0.16 * twist * seen;
	} else if (vStuff == ${at('chalk')}) diffuseColor.rgb *= 0.8 + 0.25 * worn;
	else {
		diffuseColor.rgb *= 0.95 + 0.08 * worn;
		stuffSheen = 0.88 + 0.3 * worn;
	}
	if (vCord > 0.0) stuffSheen = 1.4;
`;

const BUMP = /* glsl */ `
	if (stuffLayer[vStuff] >= 0) normal = cityLean(normal, stuffPhoto.lean, stuffAt, -vViewPosition);
	else if (stuffBump != 0.0) {
		vec3 bumpA = cross(dFdy(-vViewPosition), normal), bumpB = cross(normal, dFdx(-vViewPosition));
		float bumpDet = dot(dFdx(-vViewPosition), bumpA);
		normal = normalize(abs(bumpDet) * normal
			- sign(bumpDet) * (dFdx(stuffBump) * bumpA + dFdy(stuffBump) * bumpB));
	}`;
const GLOW = `if (vStuff == ${at('glow')}) totalEmissiveRadiance += vInk * 2.6;`;

export const PAINT = {
	...{ head: HEAD, place: PLACE, painted: PAINTED, holes: HOLES },
	...{ surface: SURFACE, colour: COLOUR, bump: BUMP, glow: GLOW }
};
export type Paint = typeof PAINT;
