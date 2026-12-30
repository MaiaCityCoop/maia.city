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
	/// The same in every pipeline to the last bit: what is lit is found again by its distance.
	@builtin(position) @invariant clip: vec4f,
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
@vertex fn corner_near(c: Corner) -> @builtin(position) vec4f {
	let at = world.sun_clip * vec4f(placed(c), 1.0);
	return vec4f((at.xy - world.near.xy) * world.near.z, at.zw);
}

/// How much of the sun a place gets, in the left half of its picture (all) or the right (the piece).
/// Nine looks, each at a place between four pixels where the GPU mixes them as they should weigh:
/// soft over five pixels, and even, with no grain to hide.
fn looked(c: vec3f, half: f32, less: f32) -> f32 {
	let size = vec2f(textureDimensions(shade));
	let on = clamp((c.xy * vec2f(0.5, -0.5) + 0.5) * size.y, vec2f(3.0), vec2f(size.y - 3.0));
	let base = floor(on + 0.5);
	let s = on + 0.5 - base;
	let start = base - 0.5 + vec2f(half * size.y, 0.0);
	let weigh = array(4.0 - 3.0 * s, vec2f(7.0), 1.0 + 3.0 * s);
	let at_ = array((3.0 - 2.0 * s) / weigh[0] - 2.0, (3.0 + s) / 7.0, s / weigh[2] + 2.0);
	var lit = 0.0;
	for (var y = 0; y < 3; y++) {
		for (var x = 0; x < 3; x++) {
			let to = (start + vec2f(at_[x].x, at_[y].y)) / size;
			lit += weigh[x].x * weigh[y].y * textureSampleCompareLevel(shade, shade_at, to, c.z - less);
		}
	}
	return lit / 144.0;
}
fn sunlit(at: vec3f, n: vec3f) -> f32 {
	// The larger the picture, the less a place must step out of its own shadow.
	let fine = max(world.near.z, 1.0);
	let close = world.sun_clip * vec4f(at + n * (0.012 / fine), 1.0);
	let on = (close.xy - world.near.xy) * world.near.z;
	let out = max(abs(on.x), abs(on.y));
	var part = 0.0;
	var lit = 0.0;
	if (world.near.z > 0.0 && out < 0.98) {
		part = 1.0 - smoothstep(0.86, 0.98, out);
		lit = looked(vec3f(on, close.z), 1.0, 0.0012 / fine) * part;
		if (part >= 1.0) { return lit; }
	}
	let c = world.sun_clip * vec4f(at + n * 0.012, 1.0);
	if (any(abs(c.xy) > vec2f(1.0)) || c.z > 1.0) { return lit + 1.0 - part; }
	return lit + looked(c.xyz, 0.0, 0.0012) * (1.0 - part);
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
