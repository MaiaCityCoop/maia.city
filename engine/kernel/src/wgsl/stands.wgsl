// What stands in the world, as the camera and the sun find it.
struct Corner {
	@location(0) place: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) at: vec4f,
	@location(4) turn: vec4f,
	@location(5) seed: f32,
}
struct Point {
	/// The same in every pipeline to the last bit: what is lit is found again by its distance.
	@builtin(position) @invariant clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) place: vec3f,
	@location(4) @interpolate(flat) seed: f32,
}
fn turned(v: vec3f, q: vec4f) -> vec3f {
	return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
fn placed(c: Corner) -> vec3f {
	return turned(c.place * c.at.w, c.turn) + c.at.xyz;
}
@vertex fn corner(c: Corner) -> Point {
	let at = placed(c);
	return Point(world.clip * vec4f(at, 1.0), at, turned(c.normal, c.turn), c.uv, c.place, c.seed);
}
@vertex fn corner_shade(c: Corner) -> @builtin(position) vec4f {
	return world.sun_clip * vec4f(placed(c), 1.0);
}
@vertex fn corner_near(c: Corner) -> @builtin(position) vec4f {
	let at = world.sun_clip * vec4f(placed(c), 1.0);
	return vec4f((at.xy - world.near.xy) * world.near.z, at.zw);
}
