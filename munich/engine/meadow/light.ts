// How a sward of grass sends light back. Grass is no painted floor: it is a depth of leaves that
// stand every way, shine through, and shade each other. For such a layer the answer is known in
// closed form (J. Ross, The radiation regime and architecture of plant stands, 1981), and both the
// single blades near the eye and the ground far away use it, which is why no border shows between
// them. The same formulas run here for the gate and in GLSL for the picture.

/**
 * What leaves standing every way pass on from the sun to the eye, averaged over all of them.
 * `between` is the angle at the leaf between the sun and the eye: 0 with the sun in one's back, pi
 * against the sun.
 */
export function scatter(leaf: number, through: number, between: number): number {
	const b = Math.PI - between;
	const [s, c] = [Math.sin(b), Math.cos(b)];
	return ((leaf + through) * (s - b * c) + Math.PI * through * c) / (3 * Math.PI);
}

/** How much sunlit leaf one sees; `sun` and `eye` are the sines of their heights over the ground.
 * Half the leaves of a lawn stand, and one sees between them the deeper, the steeper one looks;
 * the other half hang over and lie like a sheet. */
export const depth = (sun: number, eye: number) =>
	0.5 * (sun / (sun + eye)) + 0.5 * Math.min(1.25 * sun, 0.85);

/** Light a deep layer returns, as a share of what a white sheet facing the sun would. */
export const layer = (leaf: number, through: number, between: number, sun: number, eye: number) =>
	2 * scatter(leaf, through, between) * depth(sun, eye);

/** The same layer under a sky that is equally bright everywhere. */
export function underSky(leaf: number, through: number): number {
	const root = Math.sqrt(1 - Math.min(leaf + through, 0.99));
	return (1 - root) / (1 + root);
}

/** Share of the light that leaves a deep sward only after many leaves; it comes out as evenly as
 * from a sheet and is added to what one leaf sends straight to the eye. */
export const MANY = 0.4;

export const LIGHT_GLSL = /* glsl */ `
/** Leaves standing every way, seen from the eye: see light.ts. cosine: between sun and eye. */
vec3 leafScatter(vec3 leaf, vec3 through, float cosine) {
	float b = 3.14159265 - acos(clamp(cosine, -0.9999, 0.9999));
	float s = sin(b), c = cos(b);
	return ((leaf + through) * (s - b * c) + 3.14159265 * through * c) / 9.42477796;
}
float leafDepth(float sun, float eye) {
	return 0.5 * sun / (sun + eye) + 0.5 * min(1.25 * sun, 0.85);
}
/** The gloss of their wax, spread over all the ways they stand. */
float leafGloss(float cosine) {
	float half_ = sqrt(max(0.5 + 0.5 * cosine, 0.0));
	return (0.034 + 0.966 * pow(max(1.0 - half_, 0.0), 5.0)) / 8.0;
}
vec3 underSky(vec3 leaf, vec3 through) {
	vec3 root = sqrt(1.0 - min(leaf + through, vec3(0.99)));
	return (1.0 - root) / (1.0 + root);
}
`;
