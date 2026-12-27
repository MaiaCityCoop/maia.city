// How a whole tree takes the light. A photograph of a crown is mostly dark: sunlit leaves on the
// outside, near-black hollows between the masses, and leaves against the sun that glow yellow.
// The living models and the pictures of far trees read the same few lines, so both look alike.

/** For the vertex shaders: what sets one tree apart from its neighbour, and the light in a crown. */
export const CROWN = /* glsl */ `
/** 1, or -1 for a tree that is the mirror image of its model. */
float plantHand(float luck) { return fract(luck * 7.31) < 0.5 ? 1.0 : -1.0; }
/** Metres a trunk leans out per metre of height: most stand nearly upright, a few do not. */
vec2 plantLean(float luck) {
	float way = luck * 43.7, much = fract(luck * 17.3);
	return vec2(cos(way), sin(way)) * (0.008 + 0.1 * much * much);
}
/** Share of the light that comes through the leaves to a point of a crown; the crown counts as an
 * egg around its middle. */
float plantLit(vec3 at, vec2 size, vec3 to, float leafy) {
	vec3 p = at / size.xyx, d = to / size.xyx;
	float a = dot(d, d), b = dot(p, d), c = dot(p, p) - 1.0;
	float root = b * b - a * c;
	float deep = root <= 0.0 ? 0.0 : max((sqrt(root) - b) / a, 0.0);
	return mix(1.0, 0.35 + 0.65 * exp(-0.3 * max(deep - 0.4, 0.0)), leafy);
}
`;

/** How bright a leaf or a ridge of bark is by the tone of its picture; its mean is about 1. */
export const TONE = /* glsl */ `
float plantTone(float r) { return 0.4 + 0.45 * r + 1.55 * r * r; }
/** Small copies of a picture run its leaves together; this keeps them as different as they are. */
float plantGrain(float r, float mip) {
	return clamp(0.46 + (r - 0.46) * (1.0 + 0.4 * min(mip, 3.0)), 0.0, 1.0);
}
`;

/** Every leaf on a card is turned its own way. Its tone in the picture tells it from the next. */
export const LEAF_TILT = /* glsl */ `
	float plantOwn = plantTexel.r * 61.0;
	plantUpward = normalize(plantUpward
		+ vec3(cos(plantOwn), 0.6 * sin(plantOwn * 1.7), sin(plantOwn)) * 0.95 * plantLeaf);
`;

/** Bark: ridges stand out, the foot is damp and green, and the ground takes its light. */
export const BARK = /* glsl */ `
	vec3 plantX = dFdx(vCity), plantY = dFdy(vCity);
	vec3 plantR = cross(plantY, plantUpward), plantS = cross(plantUpward, plantX);
	float plantDet = dot(plantX, plantR);
	// The slope of the ridges, from the picture a step to the side and a step up.
	vec2 plantRise = vec2(textureLod(uLeaves, vLeaf + vec3(0.004, 0.0, 0.0), plantMip).r,
		textureLod(uLeaves, vLeaf + vec3(0.0, 0.004, 0.0), plantMip).r)
		- textureLod(uLeaves, vLeaf, plantMip).r;
	plantRise *= 6.0;
	vec2 plantSteep = clamp(vec2(dot(plantRise, dFdx(vLeaf.xy)), dot(plantRise, dFdy(vLeaf.xy))),
		-0.03, 0.03);
	plantUpward = normalize(abs(plantDet) * plantUpward
		- sign(plantDet) * (plantSteep.x * plantR + plantSteep.y * plantS) + 1e-9);
	float plantSpots = cityNoise(vec2(vLeaf.x * 9.0, vPlant.z * 6.0)) * 0.6
		+ cityNoise(vec2(vLeaf.x * 31.0, vPlant.z * 23.0)) * 0.4;
	float plantKind = vLeaf.z - plantFirstBark;
	// A plane sheds its bark in plates: old ones are olive, fresh ones cream.
	if (abs(plantKind - 1.0) < 0.5)
		diffuseColor.rgb *= mix(vec3(0.7, 0.7, 0.6), vec3(1.12, 1.1, 1.04), smoothstep(0.35, 0.85, plantTexel.r));
	// An old birch is black and torn at the foot.
	if (abs(plantKind - 2.0) < 0.5)
		diffuseColor.rgb *= mix(vec3(0.16, 0.14, 0.13), vec3(1.0),
			smoothstep(0.25, 0.6, vPlant.z * 0.42 + (plantSpots - 0.5) * 1.5));
	float plantNorth = 0.5 - 0.5 * plantUpward.z;
	float plantMoss = smoothstep(0.36, 0.66, plantSpots + 0.6 * exp(-vPlant.z * 1.0) - 0.12)
		* (0.3 + 0.7 * plantNorth) * exp(-max(vPlant.z - 0.6, 0.0) * 0.36);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.062, 0.084, 0.024) * (0.5 + plantTexel.r), 0.85 * plantMoss);
	// Where the trunk meets the ground it is dark and dirty.
	plantLight *= mix(0.42, 1.0, smoothstep(0.02, 0.55, vPlant.z));
`;

/** Leaves reflect on the side the light strikes and glow yellow-green on the other. */
export const CROWN_LIGHT = /* glsl */ `
#undef RE_Direct
void RE_Direct_Crown(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir,
		geometryClearcoatNormal, material, reflectedLight);
	float facing = dot(geometryNormal, directLight.direction);
	float wrapped = max(facing + 0.3, 0.0) / 1.3;
	float against = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0);
	vec3 through = material.diffuseColor * vec3(1.1, 1.18, 0.78);
	reflectedLight.directDiffuse += plantLeaf * directLight.color * RECIPROCAL_PI * (
		material.diffuseColor * (wrapped - saturate(facing)) * 0.4
		+ through * saturate(0.55 - facing) * (0.11 + 1.9 * against) * (0.15 + 0.85 * plantLight));
}
#define RE_Direct RE_Direct_Crown
`;

/** The last line stays as it is: the lake adds its own light behind it. */
export const CROWN_SHADE = /* glsl */ `
float plantOpen = smoothstep(0.06, 0.72, plantLight);
// What reaches the inside has been through other leaves and is as green as they are.
reflectedLight.indirectDiffuse *= mix(0.5 + 0.5 * plantOpen, 0.62 + 0.38 * plantOpen, plantLeaf)
	* mix(vec3(1.0), mix(vec3(0.98, 1.05, 0.62), vec3(1.04, 1.0, 0.88), plantOpen), plantLeaf);
reflectedLight.indirectSpecular *= plantOpen * (1.0 - 0.6 * plantLeaf);
#if NUM_DIR_LIGHTS > 0
{
	// Whoever looks up into a crown sees the sun come through one leaf after the other.
	float plantBelow = smoothstep(-0.1, 0.6, normalize(vCity - cameraPosition).y);
	reflectedLight.indirectDiffuse += plantLeaf * material.diffuseColor * vec3(1.02, 1.14, 0.78)
		* directionalLights[0].color * (0.034 + 0.046 * plantBelow) * (0.5 + 0.5 * plantLight);
}
#endif
reflectedLight.directDiffuse *= (0.42 + 0.58 * plantOpen) * plantSunny * (1.0 - 0.2 * plantLeaf);
// Leaves are waxed: in full sun a crown glitters grey, which takes the green out of its lights.
reflectedLight.directSpecular *= plantSunny * (1.0 + 1.2 * plantLeaf);
reflectedLight.directSpecular *= plantLight;`;

/** What a picture of a far tree keeps of the light in its crown, all lights together. */
export const HELD = /* glsl */ `
float plantHeld(float light) { return 0.56 + 0.44 * smoothstep(0.06, 0.72, light); }
`;
