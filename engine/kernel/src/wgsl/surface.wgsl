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
/// Smooth noise from 0 to 1.
fn noise(p: vec3f) -> f32 {
	let i = floor(p);
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	let a = mix(chance(i), chance(i + vec3f(1.0, 0.0, 0.0)), u.x);
	let b = mix(chance(i + vec3f(0.0, 1.0, 0.0)), chance(i + vec3f(1.0, 1.0, 0.0)), u.x);
	let c = mix(chance(i + vec3f(0.0, 0.0, 1.0)), chance(i + vec3f(1.0, 0.0, 1.0)), u.x);
	let d = mix(chance(i + vec3f(0.0, 1.0, 1.0)), chance(i + vec3f(1.0, 1.0, 1.0)), u.x);
	return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
/// Four octaves of it.
fn layers(p: vec3f) -> f32 {
	return noise(p) * 0.533 + noise(p * 2.03) * 0.267 + noise(p * 4.11) * 0.133 + noise(p * 8.23) * 0.067;
}
