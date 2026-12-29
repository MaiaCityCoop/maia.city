// What stands in the world, seen by the camera and by the sun. How it is lit is the look's.
@group(0) @binding(0) var<uniform> world: World;
@group(0) @binding(1) var shade: texture_depth_2d;
@group(0) @binding(2) var shade_at: sampler_comparison;
@group(0) @binding(3) var<uniform> look: Look;

struct Corner {
	@location(0) place: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) at: vec4f,
	@location(4) turn: vec4f,
	@location(5) seed: f32,
}
struct Point {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) place: vec3f,
	@location(4) @interpolate(flat) seed: f32,
}
/// The light with its distance, and what the passes may know of the surface.
struct Kept {
	@location(0) light: vec4f,
	@location(1) facts: vec4f,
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

fn sunlit(at: vec3f, n: vec3f) -> f32 {
	let c = world.sun_clip * vec4f(at + n * 0.012, 1.0);
	let uv = c.xy * vec2f(0.5, -0.5) + 0.5;
	if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || c.z > 1.0) {
		return 1.0;
	}
	// As soft whatever the size of the sun's picture.
	let texel = 1.0 / 4096.0;
	let spin = chance(vec3f(at.xz * 731.0, at.y * 317.0)) * 6.2832;
	var lit = 0.0;
	for (var i = 0; i < 20; i++) {
		let r = sqrt((f32(i) + 0.5) / 20.0) * 3.2 * texel;
		let a = f32(i) * 2.399963 + spin;
		lit += textureSampleCompareLevel(shade, shade_at, uv + r * vec2f(cos(a), sin(a)), c.z - 0.0008);
	}
	return lit / 20.0;
}

/// Light is kept squeezed below 1, so that an edge's four samples mix as an eye would mix them.
fn kept(light: vec3f, far: f32, n: vec3f, rough: f32, metal: f32) -> Kept {
	// A NaN is not equal to itself: it would spread, so it is black.
	let l = clamp(select(vec3f(0.0), light, light == light), vec3f(0.0), vec3f(500.0));
	let flat = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
	let back = (1.0 - abs(flat.yx)) * select(vec2f(-1.0), vec2f(1.0), flat >= vec2f(0.0));
	let oct = select(flat, back, n.z < 0.0);
	return Kept(vec4f(l / (1.0 + max(l.x, max(l.y, l.z))), far), vec4f(oct * 0.5 + 0.5, rough, metal));
}

@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
	return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 1.0, 1.0);
}
@fragment fn above(@builtin(position) p: vec4f) -> Kept {
	let ndc = vec2f(p.x / world.fade.y, 1.0 - p.y / world.fade.z) * 2.0 - vec2f(1.0, 1.0);
	let far = world.unclip * vec4f(ndc.x, ndc.y, 1.0, 1.0);
	let d = normalize(far.xyz / far.w - world.eye.xyz);
	return kept(sky(d, 0.15, world.sky.x, look), 1000.0, vec3f(0.0, 1.0, 0.0), 1.0, 0.0);
}
