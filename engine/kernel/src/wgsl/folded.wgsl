/// A direction as two numbers from 0 to 1: an eight-sided shape laid flat.
fn kernel_folded(n: vec3f) -> vec2f {
	let flat = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
	let back = (1.0 - abs(flat.yx)) * select(vec2f(-1.0), vec2f(1.0), flat >= vec2f(0.0));
	return select(flat, back, n.z < 0.0) * 0.5 + 0.5;
}
fn kernel_unfolded(e: vec2f) -> vec3f {
	let o = e * 2.0 - 1.0;
	let z = 1.0 - abs(o.x) - abs(o.y);
	let t = max(-z, 0.0);
	return normalize(vec3f(o - select(vec2f(-t), vec2f(t), o >= vec2f(0.0)), z));
}
