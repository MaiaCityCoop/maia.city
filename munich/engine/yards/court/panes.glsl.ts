// Glass in the yards: what one sees through the panes of a lift, and what every pane mirrors of the
// sky and of the houses opposite. Two draws more would be needed for real glass; this is none.

/** Half the breadth and the depth of the shaft that lift.ts builds. */
export const PANES = /* glsl */ `
/** What shines through a pane at night. */
vec3 yardLit = vec3(0.0);
/** Looks from a pane into the shaft: the landing's pale wall with its door, floor and ceiling, the
 * rails before it, on one floor the cabin. at: metres from the pane's middle and over the floor. */
vec3 yardShaft(vec2 at, float high, float what) {
	vec3 out_ = normalize(vUpward), right = vec3(out_.z, 0.0, -out_.x);
	vec3 ray = normalize(vCity - cameraPosition);
	vec3 d = vec3(dot(ray, right), ray.y, max(-dot(ray, out_), 0.03));
	d.xy += vec2(d.x < 0.0 ? -1e-4 : 1e-4, d.y < 0.0 ? -1e-4 : 1e-4);
	vec2 t = (vec2(d.x > 0.0 ? 0.92 : -0.92, d.y > 0.0 ? high : 0.0) - at) / d.xy;
	float far = min(min(t.x, t.y), 1.82 / d.z);
	vec3 p = vec3(at + d.xy * far, d.z * far);
	float px = max(length(fwidth(at)), 0.003);
	vec3 tone = vec3(0.66, 0.64, 0.58);
	if (p.z > 1.81) {
		float door = smoothstep(px, -px, max(abs(p.x) - 0.5, p.y - 2.1));
		float leaf = smoothstep(0.012 + px, 0.0, abs(p.x));
		if (abs(what - 1.0) > 0.5) tone = mix(tone, vec3(0.3, 0.31, 0.32) * (1.0 - 0.6 * leaf), door);
		tone *= 1.0 - 0.5 * smoothstep(0.35, 0.0, high - p.y);
	} else if (t.y < t.x) tone = d.y > 0.0 ? vec3(0.42, 0.41, 0.39) : vec3(0.34, 0.32, 0.29);
	else tone *= 0.8;
	// Two rails and the ropes run up through the middle of the shaft.
	vec2 m = at + d.xy * (0.9 / d.z);
	float rail = smoothstep(0.035 + px, 0.03, abs(abs(m.x) - 0.62)) + 0.7 * smoothstep(0.012 + px, 0.006, abs(m.x - 0.09));
	if (0.9 / d.z < far) tone *= 1.0 - 0.8 * min(rail, 1.0);
	vec3 lamp = vec3(1.0, 0.84, 0.62) * (0.35 + 0.65 * smoothstep(0.0, high, p.y));
	if (what > 1.5 && 0.4 / d.z < far) {
		m = at + d.xy * (0.4 / d.z);
		float body = smoothstep(px, -px, max(abs(m.x) - 0.74, abs(m.y - 1.2) - 1.16));
		float open_ = smoothstep(px, -px, max(abs(m.x) - 0.5, abs(m.y - 1.45) - 0.62));
		tone = mix(tone, mix(vec3(0.36, 0.37, 0.38), vec3(0.6, 0.57, 0.5), open_), body);
		lamp = mix(lamp, vec3(1.0, 0.9, 0.74) * mix(0.3, 2.2, open_), body);
	}
	yardLit = tone * lamp;
	// Light comes in from three sides, but less with every metre.
	return tone * 0.62 * exp(-p.z * 0.22);
}
/** No two panes hang quite alike. */
vec3 yardHung(vec3 n) {
	float own = floor(vSkin.z * 7.0) + floor(vCity.x * 0.31) * 3.0;
	return normalize(n + 0.03 * (vec3(cityHash(vec2(own, 1.0)), cityHash(vec2(own, 2.0)), cityHash(vec2(own, 3.0))) - 0.5)
		+ 0.012 * (cityNoise(vCity.xy * 1.1 + vCity.z) - 0.5));
}`;

/** Runs once the light is known. The house opposite stands a yard's breadth away. */
export const MIRROR = /* glsl */ `
if (pane) {
	vec3 seen_ = normalize(vViewPosition);
	vec3 back = reflect(-seen_, normal);
	vec3 way = inverseTransformDirection(back, viewMatrix);
	vec3 above = vec3(0.62, 0.76, 1.0) * dot(irradiance, vec3(0.33)) / PI;
	#ifdef USE_ENVMAP
		above = getIBLRadiance(back, back, 0.06);
	#endif
	const float gap = 11.0;
	float level = max(length(way.xz), 0.05);
	float hit = max(vSkin.z, 0.0) + vYardAt.y + way.y / level * gap;
	vec2 side_ = vCity.xz + way.xz / level * gap;
	float plot = floor((side_.x + side_.y) / 11.0), roof = 11.5 + 5.0 * cityHash(vec2(plot, 4.0));
	float x = side_.x + side_.y, blur_ = max(length(fwidth(vYardAt)) * 3.0, 0.06);
	float cell = abs(fract(x / 2.6) - 0.5) * 2.6, row = abs(fract((hit - 1.7) / 3.2 + 0.5) - 0.5) * 3.2;
	float hole = smoothstep(blur_, -blur_, cell - 0.55) * smoothstep(blur_, -blur_, row - 0.8);
	vec3 wall_ = mix(vec3(0.62, 0.54, 0.42), vec3(0.6, 0.6, 0.57), cityHash(vec2(plot, 9.0)));
	vec3 across = wall_ * irradiance * 1.4 / PI * (1.0 - 0.72 * hole);
	float tall = smoothstep(blur_ + 0.1, -blur_ - 0.1, hit - roof);
	// The low sun runs along the pane, and what is behind it does not see it at all.
	reflectedLight.directDiffuse *= smoothstep(0.2, 0.55, dot(normal, directLight.direction));
	// Two panes with four sides throw back twice what one does.
	float bend = 0.17 + 0.83 * pow(1.0 - clamp(dot(seen_, normal), 0.0, 1.0), 3.5);
	reflectedLight.indirectSpecular = mix(above, across, tall) * bend;
}`;
