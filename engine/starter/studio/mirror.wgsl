// What really stands where a surface mirrors, found by walking through the picture itself. Alpha:
// how sure it is; where nothing was found the light's own room stays.
fn pass_(p: At, k: Look) -> vec4f {
	let far = far_at(p.uv);
	let rough = rough_at(p.uv);
	if (far > 60.0 || rough > 0.6) { return vec4f(0.0); }
	let n = normal_at(p.uv);
	let way = way_at(p.uv);
	let to = reflect(way, n);
	let start = place_at(p.uv) + n * (0.007 + far * 0.002);
	var t = 0.02 * (1.0 + fract(52.9829 * fract(dot(p.pixel, vec2f(0.0671106, 0.0058372)))));
	var before = 0.0;
	var found = false;
	for (var i = 0; i < 30; i++) {
		let s = seen_from(start + to * t);
		if (s.z < 0.0 || any(s.xy < vec2f(0.0)) || any(s.xy > vec2f(1.0))) { break; }
		let behind = s.z - far_at(s.xy);
		if (behind > 0.002 && behind < 0.03 + (t - before) * 1.6) { found = true; break; }
		before = t;
		t *= 1.18;
	}
	if (!found) { return vec4f(0.0); }
	var near = before;
	var past = t;
	for (var j = 0; j < 5; j++) {
		let mid = (near + past) * 0.5;
		let s = seen_from(start + to * mid);
		if (s.z > far_at(s.xy)) { past = mid; } else { near = mid; }
	}
	let hit = seen_from(start + to * past);
	let rim = min(min(hit.x, 1.0 - hit.x), min(hit.y, 1.0 - hit.y));
	// A mirror that shows the back of something shows what we cannot see.
	let facing = 1.0 - smoothstep(-0.1, 0.1, dot(normal_at(hit.xy), to));
	let sure = smoothstep(0.0, 0.08, rim) * facing * (1.0 - smoothstep(0.3, 0.6, rough));
	// A glint hit by one ray and missed by the next would be a speck.
	return vec4f(min(color_at(hit.xy), vec3f(1.5)) * sure, sure);
}
