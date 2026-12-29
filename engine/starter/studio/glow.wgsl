// Only what is brighter than white, spread wide.
fn pass_(p: At, k: Look) -> vec4f {
	var all = vec3f(0.0);
	var weight = 0.0;
	// Turned from pixel to pixel: at fixed places a glint would show as a ring of dots.
	let spin = fract(52.9829 * fract(dot(p.pixel, vec2f(0.0671106, 0.0058372)))) * 6.2832;
	for (var i = 0; i < 32; i++) {
		let r = sqrt((f32(i) + 0.5) / 32.0);
		let a = f32(i) * 2.399963 + spin;
		let w = exp(-r * r * 3.0);
		let c = min(made(3, p.uv + vec2f(cos(a), sin(a)) * r * 0.05 * vec2f(p.texel.x / p.texel.y, 1.0)).rgb, vec3f(2.4));
		all += c * smoothstep(0.9, 2.2, max(c.x, max(c.y, c.z))) * w;
		weight += w;
	}
	return vec4f(all / weight, 1.0);
}
