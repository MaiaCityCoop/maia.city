// The same noise for what is drawn in the world, where a surface asks for it seven times a pixel: its
// numbers lie ready in a table (grain.rs), four neighbours in each place, and are only mixed here.
@group(0) @binding(4) var noise_table: texture_3d<f32>;
fn noise(p: vec3f) -> f32 {
	let i = vec3i(floor(p));
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	let near = textureLoad(noise_table, i & vec3i(63), 0);
	let past = textureLoad(noise_table, (i + vec3i(0, 0, 1)) & vec3i(63), 0);
	let all = mix(near, past, u.z);
	let two = mix(all.xy, all.zw, u.y);
	return mix(two.x, two.y, u.x);
}
