// A photographer's studio: one large soft light above, a tall strip at one side, a cool window at
// the other, and a room that is dark enough for them to show in whatever mirrors.
fn soft_box(d: vec3f, to: vec3f, side: vec3f, half: vec2f, rough: f32) -> f32 {
	let ahead = dot(d, to);
	let up = cross(to, side);
	let p = abs(vec2f(dot(d, side), dot(d, up)) / max(ahead, 0.05));
	// A rough surface sees it wider and weaker.
	let wide = 0.03 + rough * rough * 1.6;
	let in_x = 1.0 - smoothstep(half.x - wide * 0.5, half.x + wide, p.x);
	let in_y = 1.0 - smoothstep(half.y - wide * 0.5, half.y + wide, p.y);
	let spread = (half.x * half.y) / ((half.x + wide * 0.4) * (half.y + wide * 0.4));
	return in_x * in_y * spread * smoothstep(0.0, 0.25, ahead);
}
fn sky(d: vec3f, rough: f32, strength: f32, k: Look) -> vec3f {
	let warm = vec3f(1.0, 0.86, 0.70);
	let cool = vec3f(0.62, 0.78, 1.0);
	let above = soft_box(d, normalize(vec3f(0.25, 1.0, 0.15)), normalize(vec3f(1.0, -0.25, 0.0)), vec2f(0.75, 0.5), rough);
	let strip = soft_box(d, normalize(vec3f(-0.9, 0.42, 0.35)), normalize(vec3f(0.36, 0.0, 0.93)), vec2f(0.16, 0.7), rough);
	let window = soft_box(d, normalize(vec3f(0.55, 0.38, -0.95)), normalize(vec3f(0.87, 0.0, 0.5)), vec2f(0.42, 0.32), rough);
	let height = smoothstep(-0.25 - rough * 0.5, 0.7 + rough * 0.4, d.y);
	let room = mix(vec3f(0.075, 0.062, 0.052), vec3f(0.20, 0.205, 0.22), height) * k.room;
	return (room + (warm * above * 2.6 + warm * strip * 2.2 + cool * window * 1.7) * k.boxes) * strength;
}
fn gloss(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f) -> vec3f {
	let h = normalize(v + l);
	let a = max(rough * rough, 0.004);
	let nh = max(dot(n, h), 0.0);
	let nv = max(dot(n, v), 0.001);
	let nl = max(dot(n, l), 0.0);
	let d = a * a / (3.14159 * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0));
	let see = 0.5 / max(nl * sqrt(nv * nv * (1.0 - a * a) + a * a) + nv * sqrt(nl * nl * (1.0 - a * a) + a * a), 0.0001);
	return min(d * see, 80.0) * (f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0)) * nl;
}
/// How much of what comes from the mirror's side a surface gives back (Karis' fit).
fn gives_back(f0: vec3f, rough: f32, nv: f32) -> vec3f {
	let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
	let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
	let ab = vec2f(-1.04, 1.04) * a + r.zw;
	return f0 * ab.x + ab.y;
}
fn light(s: Lit, k: Look) -> vec3f {
	let f0 = mix(vec3f(0.04), s.color, s.metal);
	let nv = max(dot(s.normal, s.eye), 0.001);
	let sun_light = s.sun_light * k.sun;
	let back = gives_back(f0, s.rough, nv);
	let sun = max(dot(s.normal, s.sun), 0.0) * sun_light / 3.14159;
	// Light that the lit floor throws up again, warm and only from below.
	let floor = vec3f(0.30, 0.25, 0.20) * max(-s.normal.y * 0.5 + 0.5, 0.0) * 0.35 * k.boxes * s.sky;
	var all = s.color * (1.0 - s.metal) * (sun + sky(s.normal, 1.0, s.sky, k) * 0.62 + floor) * (1.0 - back);
	all += gloss(s.normal, s.eye, s.sun, s.rough, f0) * sun_light;
	all += sky(reflect(-s.eye, s.normal), s.rough, s.sky, k) * back;
	if (s.coat > 0.0) {
		let edge = gives_back(vec3f(0.04), 0.08, max(dot(s.shape, s.eye), 0.001)) * s.coat;
		all = all * (1.0 - edge) + gloss(s.shape, s.eye, s.sun, 0.08, vec3f(0.04)) * sun_light * s.coat;
		all += sky(reflect(-s.eye, s.shape), 0.08, s.sky, k) * edge;
	}
	return mix(all, sky(-s.eye, 0.15, s.sky, k), smoothstep(s.reach * 1.5, s.reach * 7.0, s.far));
}
