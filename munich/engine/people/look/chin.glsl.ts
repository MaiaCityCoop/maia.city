// The shade under a chin. The sun's own shadow map is too coarse for it: against specks it looks
// for the sun six centimetres off the skin, and a chin stands out no further than that. So the skin
// of a neck works it out: seen from below a jaw is an egg, its edge rises from the chin to the ears,
// and a neck knows where it lies under it and which way it looks (headOver in people-glsl.ts). The
// egg was laid through what lines cast from the necks of all 24 heads really meet on them.
import { FACE_MARK, TRUNK_MARK } from '../models/paint';
import { JAW_SHARE } from '../measured/mouth';

const n = (v: number) => v.toFixed(5);
const has = (mark: number) => `(vCode / ${mark}) % 2 == 1`;

/** How high the edge of a jaw is at the chin, and how steeply it rises to the ears. */
export const JAWS = { man: [1.529, 0.84], woman: [1.539, 0.87], child: [1.544, 0.73] } as const;
/** The egg: its middle, half its breadth and half its length, in metres. Over its edge the head
 * goes on: `fuller` by that share at the cheeks, some three centimetres up, and `high` over all. */
const EGG = { middle: 0.017, wide: 0.076, long: 0.1, fuller: 0.08, high: 0.2 } as const;
/** Where the chin ends. */
const TIP = EGG.middle - EGG.long;
/** The middle of the neck, off which its skin looks outwards. */
const NECK = 0.043;
/** Half the breadth of what is throat under the egg: beside it the jaw itself turns in. */
const THROAT = 0.06;

/** Cloth has one number left for three things (near.ts): whether it is light, whether a child wears it,
 * for children have a jaw of their own, and by how many metres the head over it has moved up. */
export const TELLS = /* glsl */ `
float tellCloth(float light, float child, float up) { return light + 0.25 * child + clamp(up, -0.11, 0.11); }
`;
export const CHIN = /* glsl */ `
/** How much of the sky before it skin sees past the jaw over it. */
float chinSky(float x, float y, float z, float low, float steep) {
	// Which way it looks, and how far it is from here that way to the edge of the egg.
	float size = max(length(vec2(x, z - ${n(NECK)})), 0.001);
	float dx = x / size, dz = (z - ${n(NECK)}) / size;
	float px = x / ${n(EGG.wide)}, pz = (z - ${n(EGG.middle)}) / ${n(EGG.long)};
	float qx = dx / ${n(EGG.wide)}, qz = dz / ${n(EGG.long)};
	float a = qx * qx + qz * qz, b = px * qx + pz * qz, c = px * px + pz * pz - 1.0;
	float far = max((sqrt(max(b * b - a * c, 0.0)) - b) / a, 0.0);
	float up = low + steep * max(z + dz * far - (${n(TIP)}), 0.0) - y;
	// A jaw is round underneath and no board: right at its edge there is light as well.
	float high = atan(max(up, 0.0) + 0.0127, far + 0.0127);
	return 0.92 * (high + sin(high) * cos(high)) * 0.63662;
}
/** Metres that the way to the sun runs inside of a jaw, or of the cheek and the head over it: above
 * 0 it is in their shadow. */
float chinDeep(float x, float y, float z, float sx, float sy, float sz, float low, float steep) {
	float up = low + steep * (z - (${n(TIP)})) - y;
	float rises = max(sy - steep * sz, 0.05), far = max(up, 0.0) / rises;
	float px = (x + sx * far) / ${n(EGG.wide)}, pz = (z + sz * far - (${n(EGG.middle)})) / ${n(EGG.long)};
	float qx = sx / ${n(EGG.wide)}, qz = sz / ${n(EGG.long)};
	// What passes beside the jaw on the side of the sun may still meet the cheek further up.
	float on = clamp(-(px * qx + pz * qz) / max(qx * qx + qz * qz, 0.0001), 0.0, ${n(EGG.high)} / rises);
	float wide = 1.0 + min(${n(EGG.fuller / 0.03)} * on * rises, ${n(EGG.fuller)});
	return (wide - length(vec2(px + qx * on, pz + qz * on))) * ${n(EGG.wide)};
}
/** How much of the skin at a place of the standing head is neck: not the cheek over the edge of the
 * jaw, nor what turns in under it, which goes along a little with whoever speaks (\`told\`): every
 * head has an edge of its own, and the sun would draw a crease along the cheek of a narrow one. In
 * front it is the chin that hangs over, and all of its underside lies in the shade. Skin turns in
 * well below the egg, whose edge is what throws the shadow. The throat goes along a little as well,
 * but lies far inside the egg: left out, it would be a lit rim right behind the chin. */
float neckHere(float x, float y, float z, float told, float low, float steep) {
	float edge = low + 0.55 * steep * max(z - (${n(TIP)}), 0.0);
	float side = smoothstep(-0.07, -0.045, z);
	float goes = smoothstep(mix(0.35, 0.12, side), mix(0.75, 0.35, side), told / ${n(JAW_SHARE)})
		* smoothstep(0.78, 0.86, length(vec2(x / ${n(THROAT)}, (z - ${n(EGG.middle)}) / ${n(EGG.long)})));
	return smoothstep(edge + mix(0.007, 0.0, side), edge - mix(0.003, 0.008, side), y) * (1.0 - goes);
}
/** How much skin, cloth, and the chest that is painted on cloth in its cut, belongs to the neck: all
 * of it up to the collar and a little on, or the shadow would end at a seam. From the shoulders on
 * the shadows of the city are enough. */
float aroundNeck(float x, float y, float z) {
	return smoothstep(0.17, 0.125, length(vec2(x, z - 0.014))) * smoothstep(1.36, 1.39, y);
}
/** What cloth was told by \`tellCloth\`: whether a child wears it, and how far up its head moved. */
float childHere(float told) { return step(0.125, told - step(0.5, told)); }
float movedUp(float told) { return told - step(0.5, told) - 0.25 * childHere(told); }
/** Where this place lies under its head, how much of it is neck, and which way the head looks. */
vec3 chinSpot;
float chinNeck = 0.0;
vec2 chinJaw;
void underChin(bool shirt) {
	// The people of a stadium and of boats do not know how their heads are turned: straight, then.
	// So for whoever looks at the sky or at the ground: nothing hangs over that neck.
	float up = length(vLock.zw);
	float told = smoothstep(0.25, 0.4, up) * smoothstep(1.75, 1.6, up);
	if (shirt && told <= 0.0) return;
	chinSpot = vRest;
	if (told > 0.5) chinSpot += shirt ? vec3(vLock.x, movedUp(vLimb.z), vLock.y) : vec3(vLimb.y, vLimb.x, vLimb.z);
	bool child = shirt ? childHere(vLimb.z) > 0.5 : ${has(FACE_MARK.child)};
	bool man = shirt ? !(${has(TRUNK_MARK.woman)}) : ${has(FACE_MARK.man)};
	chinJaw = child ? vec2(${JAWS.child.map(n)}) : man ? vec2(${JAWS.man.map(n)}) : vec2(${JAWS.woman.map(n)});
	chinNeck = neckHere(vRest.x, vRest.y, vRest.z, shirt ? 0.0 : vLock.y, chinJaw.x, chinJaw.y)
		* aroundNeck(vRest.x, vRest.y, vRest.z);
	if (chinNeck <= 0.0) return;
	// The baked shade knows of a straight neck; the darker of the two counts, not both.
	skyHere = min(skyHere, mix(1.0, 0.42 + 0.58 * chinSky(chinSpot.x, chinSpot.y, chinSpot.z, chinJaw.x, chinJaw.y), chinNeck));
	chinNeck *= told;
}
/** What of the sun gets past the jaw, \`toSun\` in the city; in skin the red of it creeps furthest. */
vec3 pastChin(vec3 toSun) {
	if (chinNeck <= 0.0) return vec3(1.0);
	// Into the frame of the head, which is turned and nods.
	float up = length(vLock.zw);
	vec2 ahead = vLock.zw / up;
	up -= 1.0;
	float level = sqrt(max(1.0 - up * up, 0.0)), along = dot(toSun.xz, ahead);
	vec3 sun = vec3(dot(toSun.xz, vec2(-ahead.y, ahead.x)), toSun.y * level - along * up, -(along * level + toSun.y * up));
	float deep = chinDeep(chinSpot.x, chinSpot.y, chinSpot.z, sun.x, sun.y, sun.z, chinJaw.x, chinJaw.y);
	return 1.0 - chinNeck * smoothstep(vec3(-0.0008, -0.0012, -0.0013), vec3(0.0056, 0.005, 0.0048), vec3(deep));
}
`;
/** The same shadow on what is no skin: there its edge is not red. */
export const CHIN_LIGHT = /* glsl */ `
	#if NUM_DIR_LIGHTS > 0
		if (chinNeck > 0.0 && fleshy < 0.5) {
			float past = pastChin((vec4(directLight.direction, 0.0) * viewMatrix).xyz).g;
			reflectedLight.directDiffuse = max(reflectedLight.directDiffuse
				- (1.0 - past) * max(dot(normal, directLight.direction), 0.0) * directLight.color * cityLit
				* mix(1.0, skyHere, 0.35) * BRDF_Lambert(diffuseColor.rgb), vec3(0.0));
			reflectedLight.directSpecular *= past;
		}
	#endif
`;
