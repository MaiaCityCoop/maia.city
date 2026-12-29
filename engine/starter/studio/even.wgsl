// The same without its grain, not across an edge.
fn pass_(p: At, k: Look) -> vec4f {
	let far = far_at(p.uv);
	var all = 0.0;
	var weight = 0.0001;
	for (var y = 0; y < 5; y++) {
		for (var x = 0; x < 5; x++) {
			let uv = p.uv + vec2f(f32(x) - 2.0, f32(y) - 2.0) * p.texel;
			let w = exp(-abs(far_at(uv) - far) / (far * 0.01));
			all += made(0, uv).x * w;
			weight += w;
		}
	}
	return vec4f(all / weight, 0.0, 0.0, 1.0);
}
