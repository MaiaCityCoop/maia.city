@group(1) @binding(0) var<uniform> params: Params;

@fragment fn shaded(p: Point) -> @location(0) vec4f {
	let n = normalize(p.normal);
	let given = surface(SurfaceIn(p.place, p.world, n, p.uv, p.seed), params);
	// Whatever a surface says, the light gets numbers it can work with.
	let color = clamp(given.color, vec3f(0.0), vec3f(1.0));
	let rough = clamp(given.rough, 0.04, 1.0);
	let metal = clamp(given.metal, 0.0, 1.0);
	let coat = clamp(given.coat, 0.0, 1.0);
	let odd = dot(given.normal, n) <= 0.05 || dot(given.normal, given.normal) > 100.0;
	let m = select(normalize(given.normal + n * 0.0001), n, odd);

	let v = normalize(world.eye.xyz - p.world);
	let l = world.sun.xyz;
	let f0 = mix(vec3f(0.04), color, metal);
	let sun = world.sun_color.rgb * sunlit(p.world, n);
	// Near the ground the sky is half hidden by what stands there.
	let open = 0.62 + 0.38 * clamp(m.y * 0.5 + 0.5, 0.0, 1.0);
	let fresnel = f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - max(dot(m, v), 0.0), 5.0);

	var light = color * (1.0 - metal) * (max(dot(m, l), 0.0) * sun / 3.14159 + sky(m, 1.0) * 0.5 * open);
	light += gloss(m, v, l, rough, f0) * sun + sky(reflect(-v, m), rough) * fresnel * open;
	if (coat > 0.0) {
		let edge = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
		light = mix(light, light * (1.0 - edge), coat);
		light += coat * (gloss(n, v, l, 0.08, vec3f(0.04)) * sun + sky(reflect(-v, n), 0.08) * edge * open);
	}
	let away = smoothstep(world.fade.w * 2.0, world.fade.w * 9.0, distance(p.world, world.eye.xyz));
	light = mix(light, sky(normalize(p.world - world.eye.xyz), 0.15), away);
	// A NaN is not equal to itself: it would spread, so it is black.
	light = select(vec3f(0.0), light, light == light);
	return seen(light, p.clip.xy);
}
