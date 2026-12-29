// How much stands close around each place and keeps the light away: what makes things touch.
/// The golden angle on, without a sine for each.
fn next(d: vec2f) -> vec2f {
	return vec2f(d.x * -0.73737 - d.y * 0.67549, d.x * 0.67549 - d.y * 0.73737);
}
fn pass_(p: At, k: Look) -> vec4f {
	let far = far_at(p.uv);
	if (far > 200.0) { return vec4f(0.0); }
	let n = normal_at(p.uv);
	let at = place_at(p.uv) + n * 0.004;
	let spin = fract(52.9829 * fract(dot(p.pixel, vec2f(0.0671106, 0.0058372)))) * 6.2832;
	let side = normalize(cross(n, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.9)));
	let up = cross(n, side);
	var hidden = 0.0;
	var turn = vec2f(cos(spin), sin(spin));
	for (var i = 0; i < 14; i++) {
		let u = (f32(i) + 0.5) / 14.0;
		let r = sqrt(u) * 0.96;
		let to = (side * turn.x + up * turn.y) * r + n * sqrt(1.0 - r * r);
		let reach = mix(0.015, k.near, fract(u * 7.0 + spin));
		let s = seen_from(at + to * reach);
		let behind = s.z - far_at(s.xy);
		hidden += step(0.003 + far * 0.0008, behind) * (1.0 - smoothstep(reach, reach * 3.0, behind));
		turn = next(turn);
	}
	return vec4f(hidden / 14.0, 0.0, 0.0, 1.0);
}
