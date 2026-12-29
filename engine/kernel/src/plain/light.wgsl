fn sky(d: vec3f, rough: f32, strength: f32, k: Look) -> vec3f {
	let up = smoothstep(-0.1 - rough * 0.6, 0.55 + rough * 0.6, d.y);
	let ground = vec3f(0.36, 0.33, 0.30);
	let low = vec3f(0.93, 0.89, 0.83);
	let high = vec3f(0.42, 0.56, 0.76);
	let above = mix(low, high, smoothstep(0.0, 0.9 + rough, d.y));
	return mix(ground, above, up) * strength;
}
fn gloss(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f) -> vec3f {
	let h = normalize(v + l);
	let a = max(rough * rough, 0.002);
	let nh = max(dot(n, h), 0.0);
	let nv = max(dot(n, v), 0.001);
	let nl = max(dot(n, l), 0.0);
	let d = a * a / (3.14159 * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0));
	let q = a * 0.5;
	let g = 1.0 / ((nv * (1.0 - q) + q) * (nl * (1.0 - q) + q) * 4.0);
	return min(d * g, 60.0) * (f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0)) * nl;
}
fn light(s: Lit, k: Look) -> vec3f {
	let f0 = mix(vec3f(0.04), s.color, s.metal);
	// Near the ground the sky is half hidden by what stands there.
	let open = 0.62 + 0.38 * clamp(s.normal.y * 0.5 + 0.5, 0.0, 1.0);
	let fresnel = f0 + (max(vec3f(1.0 - s.rough), f0) - f0) * pow(1.0 - max(dot(s.normal, s.eye), 0.0), 5.0);
	let sun = max(dot(s.normal, s.sun), 0.0) * s.sun_light / 3.14159;
	var all = s.color * (1.0 - s.metal) * (sun + sky(s.normal, 1.0, s.sky, k) * 0.5 * open);
	all += gloss(s.normal, s.eye, s.sun, s.rough, f0) * s.sun_light;
	all += sky(reflect(-s.eye, s.normal), s.rough, s.sky, k) * fresnel * open;
	if (s.coat > 0.0) {
		let edge = 0.04 + 0.96 * pow(1.0 - max(dot(s.shape, s.eye), 0.0), 5.0);
		all = mix(all, all * (1.0 - edge), s.coat);
		let coat = gloss(s.shape, s.eye, s.sun, 0.08, vec3f(0.04)) * s.sun_light;
		all += s.coat * (coat + sky(reflect(-s.eye, s.shape), 0.08, s.sky, k) * edge * open);
	}
	return mix(all, sky(-s.eye, 0.15, s.sky, k), smoothstep(s.reach * 2.0, s.reach * 9.0, s.far));
}
