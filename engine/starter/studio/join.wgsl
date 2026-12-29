// The scene with its shadows of touch and its real reflections.
fn pass_(p: At, k: Look) -> vec4f {
	let far = far_at(p.uv);
	var c = color_at(p.uv);
	if (far > 200.0) { return vec4f(c, far); }
	let n = normal_at(p.uv);
	let way = way_at(p.uv);
	let rough = rough_at(p.uv);
	let metal = metal_at(p.uv);
	let hidden = clamp(made(1, p.uv).x * k.touch, 0.0, 0.95);
	// The rougher the surface, the wider it gathers.
	var there = vec4f(0.0);
	let wide = 1.0 + rough * 26.0;
	for (var i = 0; i < 9; i++) {
		let a = f32(i) * 2.399963;
		there += made(2, p.uv + vec2f(cos(a), sin(a)) * sqrt(f32(i) / 9.0) * wide * p.texel);
	}
	there = there / 9.0;
	let tint = mix(vec3f(0.04), c / max(max(c.x, max(c.y, c.z)), 0.001) * 0.85, metal);
	let edge = pow(1.0 - max(dot(n, -way), 0.0), 5.0);
	let back = tint + (max(vec3f(1.0 - rough), tint) - tint) * edge;
	let room = sky(reflect(way, n), rough, sky_strength(), k);
	c *= 1.0 - hidden * 0.85;
	c += (there.rgb - room * there.a) * back * k.mirror;
	// The pixels of an edge belong to what stands in front, or the lens would fray it.
	var front = far;
	for (var j = 0; j < 4; j++) {
		let b = f32(j) * 1.5708;
		front = min(front, far_at(p.uv + vec2f(cos(b), sin(b)) * p.texel * 1.2));
	}
	return vec4f(max(c, vec3f(0.0)), front);
}
