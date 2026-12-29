// Smooth noise as a text is read on its own and as a pass has it: worked out, with no table.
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
