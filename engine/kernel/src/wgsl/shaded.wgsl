@group(1) @binding(0) var<uniform> params: Params;

/// What a surface is, without any light: lit.wgsl reads it for each of a pixel's four samples.
struct KernelFacts {
	/// The surface's own normal and the shape's.
	@location(0) turned_to: vec4u,
	/// The color's root, for the eye sees small steps in the dark; and the coat.
	@location(1) color: vec4f,
	/// Rough, metal, and how much it turns away from us within a pixel.
	@location(2) kind: vec4f,
	/// Metres from the eye; 0: nothing stands there.
	@location(3) far: vec4f,
}
@fragment fn shaded(p: Point) -> KernelFacts {
	let n = normalize(p.normal);
	let eye = world.eye.xyz - p.world;
	let far = length(eye);
	let turns = fwidth(dot(n, eye / far));
	let given = surface(SurfaceIn(p.place, p.world, n, p.uv, p.seed), params);
	// Whatever a surface says, the light gets numbers it can work with.
	let odd = !(dot(given.normal, n) > 0.05 && dot(given.normal, given.normal) <= 100.0);
	let own = select(normalize(given.normal + n * 0.0001), n, odd);
	return KernelFacts(
		vec4u(vec4f(kernel_folded(own), kernel_folded(n)) * 65535.0 + 0.5),
		vec4f(sqrt(clamp(given.color, vec3f(0.0), vec3f(1.0))), clamp(given.coat, 0.0, 1.0)),
		vec4f(clamp(given.rough, 0.04, 1.0), clamp(given.metal, 0.0, 1.0), clamp(turns * 2.0, 0.0, 1.0), 1.0),
		vec4f(far, 0.0, 0.0, 0.0),
	);
}

/// Only what a surface cuts out of itself: its colour is asked for by nobody, so no GPU works it out.
@fragment fn kernel_outline(p: Point) {
	_ = surface(SurfaceIn(p.place, p.world, normalize(p.normal), p.uv, p.seed), params);
}
