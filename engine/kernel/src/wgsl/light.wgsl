struct World {
	clip: mat4x4f,
	sun_clip: mat4x4f,
	unclip: mat4x4f,
	eye: vec4f,
	sun: vec4f,
	sun_color: vec4f,
	sky: vec4f,
	fade: vec4f,
}
@group(0) @binding(0) var<uniform> world: World;
@group(0) @binding(1) var shade: texture_depth_2d;
@group(0) @binding(2) var shade_at: sampler_comparison;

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

/// The sky towards `d`, softer the rougher the surface that asks.
fn sky(d: vec3f, rough: f32) -> vec3f {
	let up = smoothstep(-0.1 - rough * 0.6, 0.55 + rough * 0.6, d.y);
	let ground = vec3f(0.36, 0.33, 0.30);
	let low = vec3f(0.93, 0.89, 0.83);
	let high = vec3f(0.42, 0.56, 0.76);
	let above = mix(low, high, smoothstep(0.0, 0.9 + rough, d.y));
	return mix(ground, above, up) * world.sky.x;
}

fn sunlit(at: vec3f, n: vec3f) -> f32 {
	let c = world.sun_clip * vec4f(at + n * 0.012, 1.0);
	let uv = c.xy * vec2f(0.5, -0.5) + 0.5;
	if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || c.z > 1.0) {
		return 1.0;
	}
	let texel = 1.0 / f32(textureDimensions(shade).x);
	let spin = chance(vec3f(at.xz * 731.0, at.y * 317.0)) * 6.2832;
	var lit = 0.0;
	for (var i = 0; i < 20; i++) {
		let r = sqrt((f32(i) + 0.5) / 20.0) * 3.2 * texel;
		let a = f32(i) * 2.399963 + spin;
		lit += textureSampleCompareLevel(shade, shade_at, uv + r * vec2f(cos(a), sin(a)), c.z - 0.0008);
	}
	return lit / 20.0;
}

fn gloss(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f) -> vec3f {
	let h = normalize(v + l);
	let a = max(rough * rough, 0.002);
	let nh = max(dot(n, h), 0.0);
	let nv = max(dot(n, v), 0.001);
	let nl = max(dot(n, l), 0.0);
	let d = a * a / (3.14159 * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0));
	let k = a * 0.5;
	let g = 1.0 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) * 4.0);
	return min(d * g, 60.0) * (f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0)) * nl;
}

/// Filmic, and dithered so that a clear sky shows no bands.
fn seen(light: vec3f, at: vec2f) -> vec4f {
	let x = max(light, vec3f(0.0)) * 0.82;
	let film = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
	let dither = (chance(vec3f(at, 1.0)) - 0.5) / 255.0;
	return vec4f((pow(film, vec3f(1.0 / 2.2)) + dither) * world.fade.x, 1.0);
}

@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
	return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 1.0, 1.0);
}
@fragment fn above(@builtin(position) p: vec4f) -> @location(0) vec4f {
	let ndc = vec2f(p.x / world.fade.y, 1.0 - p.y / world.fade.z) * 2.0 - vec2f(1.0, 1.0);
	let far = world.unclip * vec4f(ndc.x, ndc.y, 1.0, 1.0);
	return seen(sky(normalize(far.xyz / far.w - world.eye.xyz), 0.15), p.xy);
}
