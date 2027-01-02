// The light over the whole picture, once for each surface that a pixel shows. What the surfaces are was
// written down by shaded.wgsl, four samples a pixel: here is no surface's own text, and there no light's.
@group(0) @binding(1) var shade: texture_depth_2d;
@group(0) @binding(2) var shade_at: sampler_comparison;
@group(0) @binding(3) var<uniform> look: Look;
@group(1) @binding(0) var turned_to: texture_multisampled_2d<u32>;
@group(1) @binding(1) var colors: texture_multisampled_2d<f32>;
@group(1) @binding(2) var kinds: texture_multisampled_2d<f32>;
@group(1) @binding(3) var fars: texture_multisampled_2d<f32>;

/// The light with its distance, and what the passes may know of the surface.
struct Kept {
	@location(0) light: vec4f,
	@location(1) facts: vec4f,
}
/// Metres from the eye from which on a shadow is looked at less closely.
const FAR_OFF = 24.0;
/// How much of the sun a place gets, in the left half of its picture (all) or the right (the piece).
/// Nine looks, each at a place between four pixels where the GPU mixes them as they should weigh:
/// soft over five pixels, and even, with no grain to hide. Far off nobody sees how soft it is: four do.
fn looked(c: vec3f, half: f32, less: f32, far: f32) -> f32 {
	let size = vec2f(textureDimensions(shade));
	let on = clamp((c.xy * vec2f(0.5, -0.5) + 0.5) * size.y, vec2f(3.0), vec2f(size.y - 3.0));
	if (far > FAR_OFF) {
		var some = 0.0;
		for (var i = 0; i < 4; i++) {
			let to = on + vec2f(f32(i & 1) - 0.5 + half * size.y, f32(i >> 1) - 0.5);
			some += textureSampleCompareLevel(shade, shade_at, to / size, c.z - less);
		}
		return some * 0.25;
	}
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
fn sunlit(at: vec3f, n: vec3f, far: f32) -> f32 {
	// The larger the picture, the less a place must step out of its own shadow.
	let fine = max(world.near.z, 1.0);
	let close = world.sun_clip * vec4f(at + n * (0.012 / fine), 1.0);
	let on = (close.xy - world.near.xy) * world.near.z;
	let out = max(abs(on.x), abs(on.y));
	var part = 0.0;
	var lit = 0.0;
	if (world.near.z > 0.0 && out < 0.98) {
		part = 1.0 - smoothstep(0.86, 0.98, out);
		lit = looked(vec3f(on, close.z), 1.0, 0.0012 / fine, far) * part;
		if (part >= 1.0) { return lit; }
	}
	let c = world.sun_clip * vec4f(at + n * 0.012, 1.0);
	if (any(abs(c.xy) > vec2f(1.0)) || c.z > 1.0) { return lit + 1.0 - part; }
	return lit + looked(c.xyz, 0.0, 0.0012, far) * (1.0 - part);
}

/// Light is kept squeezed below 1, so that an edge's four samples mix as an eye would mix them.
fn kept(light: vec3f, far: f32, n: vec3f, rough: f32, metal: f32) -> Kept {
	// A NaN is not equal to itself: it would spread, so it is black.
	let l = clamp(select(vec3f(0.0), light, light == light), vec3f(0.0), vec3f(500.0));
	return Kept(vec4f(l / (1.0 + max(l.x, max(l.y, l.z))), far), vec4f(kernel_folded(n), rough, metal));
}

@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
	return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 1.0, 1.0);
}
/// Whether two samples are so close and turned so alike that one light does for both, as with the
/// leaves of a tree: each has its own edges, and a pixel shows some of four. The farther off, the more
/// of them a pixel holds, and the less it matters which of them is turned where.
fn alike(far: vec2f, a: vec4u, b: vec4u) -> bool {
	if (far.x == far.y && all(a == b)) { return true; }
	let off = smoothstep(2.0, 12.0, far.x);
	if (abs(far.x - far.y) > mix(0.01, 0.04, off) * min(far.x, far.y)) { return false; }
	let s = vec4f(a) / 65535.0;
	let t = vec4f(b) / 65535.0;
	let turned = mix(0.9, 0.0, off);
	return dot(kernel_unfolded(s.xy), kernel_unfolded(t.xy)) > turned && dot(kernel_unfolded(s.zw), kernel_unfolded(t.zw)) > turned;
}
/// One of the surfaces that a pixel shows, lit; all but how far it is as its samples have it on average.
fn met(color: vec4f, kind: vec4f, far: f32, bent: vec3f, flat_: vec3f, way: vec3f) -> Kept {
	let n = normalize(flat_);
	let place = world.eye.xyz + way * far;
	var s = Lit(
		color.rgb * color.rgb,
		kind.x,
		kind.y,
		color.a,
		normalize(bent),
		n,
		place,
		-way,
		far,
		world.sun.xyz,
		vec3f(0.0),
		world.sky.x,
		world.fade.w,
		world.sky.z,
	);
	kernel_turns = kind.z * 0.5;
	// The shadow costs the most of all here: only where the look has a use for the sun.
	if (takes_sun(s, look)) { s.sun_light = world.sun_color.rgb * sunlit(place, n, far); }
	// Under a clear coat it is the coat that mirrors.
	return kept(light(s, look), far, mix(s.normal, n, s.coat), mix(s.rough, 0.08, s.coat), s.metal);
}
@fragment fn lit(@builtin(position) p: vec4f) -> Kept {
	let at = vec2i(p.xy);
	let ndc = vec2f(p.x / world.fade.y, 1.0 - p.y / world.fade.z) * 2.0 - vec2f(1.0, 1.0);
	let way = normalize((world.ways * vec4f(ndc, 0.0, 1.0)).xyz);
	var far: array<f32, 4>;
	var turns: array<vec4u, 4>;
	for (var i = 0; i < 4; i++) {
		far[i] = textureLoad(fars, at, i).x;
		turns[i] = textureLoad(turned_to, at, i);
	}
	var sum = Kept(vec4f(0.0), vec4f(0.0));
	var done = array<bool, 4>(false, false, false, false);
	for (var i = 0; i < 4; i++) {
		if (done[i]) { continue; }
		if (far[i] == 0.0) {
			// Nothing stands there: the sky, once for all that see it.
			var many = 0.0;
			for (var j = i; j < 4; j++) {
				if (far[j] == 0.0) { many += 0.25; done[j] = true; }
			}
			let one = kept(sky(way, 0.15, world.sky.x, look), 1000.0, vec3f(0.0, 1.0, 0.0), 1.0, 0.0);
			sum.light += one.light * many;
			sum.facts += one.facts * many;
			continue;
		}
		let kind = textureLoad(kinds, at, i);
		var colors_ = textureLoad(colors, at, i);
		var kinds_ = kind;
		var bent = kernel_unfolded(vec2f(turns[i].xy) / 65535.0);
		var flat_ = kernel_unfolded(vec2f(turns[i].zw) / 65535.0);
		var many = 1.0;
		for (var j = i + 1; j < 4; j++) {
			if (done[j] || !alike(vec2f(far[i], far[j]), turns[i], turns[j])) { continue; }
			// The metal says what a surface is made of: what differs there is two surfaces.
			let other = textureLoad(kinds, at, j);
			if (abs(other.y - kind.y) > 0.01) { continue; }
			colors_ += textureLoad(colors, at, j);
			kinds_ += other;
			bent += kernel_unfolded(vec2f(turns[j].xy) / 65535.0);
			flat_ += kernel_unfolded(vec2f(turns[j].zw) / 65535.0);
			many += 1.0;
			done[j] = true;
		}
		let one = met(colors_ / many, kinds_ / many, far[i], bent, flat_, way);
		sum.light += one.light * many * 0.25;
		sum.facts += one.facts * many * 0.25;
	}
	return sum;
}
