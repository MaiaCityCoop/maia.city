fn pass_(p: At, k: Look) -> vec4f {
	let x = color_at(p.uv) * 0.82;
	let film = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
	return vec4f(pow(film, vec3f(1.0 / 2.2)), 1.0);
}
