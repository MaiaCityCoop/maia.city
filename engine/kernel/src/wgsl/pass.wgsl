@group(0) @binding(0) var<uniform> world: World;
@group(0) @binding(1) var<uniform> look: Look;
@group(0) @binding(2) var smooth_at: sampler;
@group(0) @binding(3) var seen: texture_2d<f32>;
@group(0) @binding(4) var facts: texture_2d<f32>;
@group(0) @binding(5) var made0: texture_2d<f32>;
@group(0) @binding(6) var made1: texture_2d<f32>;
@group(0) @binding(7) var made2: texture_2d<f32>;
@group(0) @binding(8) var made3: texture_2d<f32>;
@group(0) @binding(9) var made4: texture_2d<f32>;
@group(0) @binding(10) var pictures: texture_2d_array<f32>;

fn spot(uv: vec2f) -> vec2i {
	let size = vec2f(textureDimensions(seen));
	return vec2i(clamp(uv * size, vec2f(0.0), size - 1.0));
}
fn color_at(uv: vec2f) -> vec3f {
	let c = textureSampleLevel(seen, smooth_at, uv, 0.0).rgb;
	return c / max(1.0 - max(c.x, max(c.y, c.z)), 0.002);
}
fn far_at(uv: vec2f) -> f32 {
	return textureLoad(seen, spot(uv), 0).a;
}
fn normal_at(uv: vec2f) -> vec3f {
	let o = textureLoad(facts, spot(uv), 0).xy * 2.0 - 1.0;
	let z = 1.0 - abs(o.x) - abs(o.y);
	let t = max(-z, 0.0);
	return normalize(vec3f(o - select(vec2f(-t), vec2f(t), o >= vec2f(0.0)), z));
}
fn rough_at(uv: vec2f) -> f32 {
	return textureLoad(facts, spot(uv), 0).z;
}
fn metal_at(uv: vec2f) -> f32 {
	return textureLoad(facts, spot(uv), 0).w;
}
fn made(n: i32, uv: vec2f) -> vec4f {
	switch n {
		case 0: { return textureSampleLevel(made0, smooth_at, uv, 0.0); }
		case 1: { return textureSampleLevel(made1, smooth_at, uv, 0.0); }
		case 2: { return textureSampleLevel(made2, smooth_at, uv, 0.0); }
		case 3: { return textureSampleLevel(made3, smooth_at, uv, 0.0); }
		case 4: { return textureSampleLevel(made4, smooth_at, uv, 0.0); }
		default: { return vec4f(0.0); }
	}
}
fn picture(which: i32, uv: vec2f, halved: f32) -> vec3f {
	return textureSampleLevel(pictures, smooth_at, uv, which, halved).rgb;
}
fn way_at(uv: vec2f) -> vec3f {
	let far = world.unclip * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 1.0, 1.0);
	return normalize(far.xyz / far.w - world.eye.xyz);
}
fn place_at(uv: vec2f) -> vec3f {
	return world.eye.xyz + way_at(uv) * far_at(uv);
}
fn seen_from(place: vec3f) -> vec3f {
	let c = world.clip * vec4f(place, 1.0);
	return vec3f(c.xy / max(c.w, 0.001) * vec2f(0.5, -0.5) + 0.5, select(-1.0, distance(place, world.eye.xyz), c.w > 0.0));
}
fn eye_place() -> vec3f {
	return world.eye.xyz;
}
fn focus() -> f32 {
	return world.sky.y;
}
fn second() -> f32 {
	return world.sky.z;
}
fn sky_strength() -> f32 {
	return world.sky.x;
}

@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
	return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 1.0, 1.0);
}
fn asked(p: vec4f, size: vec2f) -> vec4f {
	let c = pass_(At(p.xy / size, p.xy, 1.0 / size), look);
	return clamp(select(vec4f(0.0), c, c == c), vec4f(-500.0), vec4f(500.0));
}
@fragment fn between(@builtin(position) p: vec4f) -> @location(0) vec4f {
	return asked(p, max(floor(world.fade.yz * SCALE), vec2f(1.0)));
}
/// The last one is what is shown: from 0 to 1, dithered so that a clear sky shows no bands.
@fragment fn last(@builtin(position) p: vec4f) -> @location(0) vec4f {
	let c = clamp(asked(p, world.fade.yz).rgb, vec3f(0.0), vec3f(1.0));
	return vec4f((c + (chance(vec3f(p.xy, 1.0)) - 0.5) / 255.0) * world.fade.x, 1.0);
}
