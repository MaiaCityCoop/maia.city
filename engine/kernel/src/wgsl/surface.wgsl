// What a surface is told and what it answers. This text stands before every surface.wgsl; the
// numbers of its contract come as `struct Params`, one field each.
struct SurfaceIn {
	/// On the part itself, metres: grain that moves with the thing.
	place: vec3f,
	/// In the world, metres: grain that stays where it is.
	world: vec3f,
	normal: vec3f,
	uv: vec2f,
	/// Another number for every copy of a part.
	seed: f32,
}
struct SurfaceOut {
	color: vec3f,
	/// 0 a mirror, 1 chalk.
	rough: f32,
	/// 0 wood or stone, 1 metal.
	metal: f32,
	/// 0 bare, 1 under a clear coat.
	coat: f32,
	normal: vec3f,
}

/// A number from 0 to 1 for a place on a grid.
fn chance(p: vec3f) -> f32 {
	var q = fract(p * 0.1031);
	q += dot(q, q.zyx + 31.32);
	return fract((q.x + q.y) * q.z);
}
/// chance() at four corners of a grid at once, for what they share is worked out once: x + y of each,
/// its part of the sum that mixes them, and x.
fn chances(sum: vec4f, part: vec4f, x: vec4f, z: f32) -> vec4f {
	let mixed = part + x * z * 2.0 + z * 31.32;
	return fract((sum + mixed * 2.0) * (z + mixed));
}
/// Smooth noise from 0 to 1.
fn noise(p: vec3f) -> f32 {
	let i = floor(p);
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	let a = fract(i * 0.1031);
	let b = fract((i + 1.0) * 0.1031);
	let x = vec4f(a.x, b.x, a.x, b.x);
	let y = vec4f(a.yy, b.yy);
	let part = x * 31.32 + y * (y + 31.32);
	let all = mix(chances(x + y, part, x, a.z), chances(x + y, part, x, b.z), u.z);
	let two = mix(all.xy, all.zw, u.y);
	return mix(two.x, two.y, u.x);
}
/// Four octaves of it.
fn layers(p: vec3f) -> f32 {
	return noise(p) * 0.533 + noise(p * 2.03) * 0.267 + noise(p * 4.11) * 0.133 + noise(p * 8.23) * 0.067;
}
