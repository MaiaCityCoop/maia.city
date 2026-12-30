@group(1) @binding(0) var<uniform> params: Params;

@fragment fn shaded(p: Point) -> Kept {
	let n = normalize(p.normal);
	let given = surface(SurfaceIn(p.place, p.world, n, p.uv, p.seed), params);
	// Whatever a surface says, the light gets numbers it can work with.
	let odd = dot(given.normal, n) <= 0.05 || dot(given.normal, given.normal) > 100.0;
	var s = Lit(
		clamp(given.color, vec3f(0.0), vec3f(1.0)),
		clamp(given.rough, 0.04, 1.0),
		clamp(given.metal, 0.0, 1.0),
		clamp(given.coat, 0.0, 1.0),
		select(normalize(given.normal + n * 0.0001), n, odd),
		n,
		p.world,
		normalize(world.eye.xyz - p.world),
		distance(p.world, world.eye.xyz),
		world.sun.xyz,
		vec3f(0.0),
		world.sky.x,
		world.fade.w,
		world.sky.z,
	);
	// The shadow costs the most of all here: only where the look has a use for the sun.
	if (takes_sun(s, look)) { s.sun_light = world.sun_color.rgb * sunlit(p.world, n); }
	// Under a clear coat it is the coat that mirrors.
	return kept(light(s, look), s.far, mix(s.normal, n, s.coat), mix(s.rough, 0.08, s.coat), s.metal);
}

/// Only what a surface cuts out of itself: its colour is asked for by nobody, so no GPU works it out.
@fragment fn kernel_outline(p: Point) {
	_ = surface(SurfaceIn(p.place, p.world, normalize(p.normal), p.uv, p.seed), params);
}
