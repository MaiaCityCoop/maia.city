// The lens and the film: what is out of focus is soft, light glows, corners fall off, some grain.
fn blur(far: f32, k: Look) -> f32 {
	let f = max(focus(), 0.1);
	return clamp(abs(1.0 / f - 1.0 / max(far, 0.05)) * k.lens * 0.02, 0.0, 0.012);
}
fn film(x: vec3f) -> vec3f {
	return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}
fn pass_(p: At, k: Look) -> vec4f {
	let here = made(3, p.uv);
	let own = blur(here.a, k);
	let shape = vec2f(p.texel.x / p.texel.y, 1.0);
	var all = here.rgb;
	var weight = 1.0;
	// Evenly spread from pixel to pixel, which the eye takes for grain.
	let spin = fract(52.9829 * fract(dot(p.pixel, vec2f(0.0671106, 0.0058372)))) * 6.2832;
	for (var i = 0; i < 24; i++) {
		let r = sqrt((f32(i) + 0.5) / 24.0) * 0.012;
		let a = f32(i) * 2.399963 + spin;
		let c = made(3, p.uv + vec2f(cos(a), sin(a)) * r * shape);
		// What is sharp in front does not run into what is soft behind it.
		let theirs = blur(c.a, k);
		let reach = select(theirs, min(theirs, own), c.a > here.a);
		let w = smoothstep(r - 0.0015, r + 0.0005, reach);
		all += min(c.rgb, vec3f(20.0)) * w;
		weight += w;
	}
	var c = all / weight + made(4, p.uv).rgb * k.glow;
	let out = (p.uv - 0.5) * vec2f(1.0, 0.7);
	c *= 1.0 - dot(out, out) * k.corners;
	c = film(c * k.exposure);
	c = pow(c, vec3f(1.0 / 2.2));
	c += (chance(vec3f(p.pixel, 11.0)) - 0.5) * k.grain * 0.05;
	return vec4f(c, 1.0);
}
