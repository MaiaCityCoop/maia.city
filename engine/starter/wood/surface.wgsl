// Wood cut from a trunk that stands a little crooked: rings round it, fibres along it.
fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
	var at = p.place + vec3f(p.seed * 1.37, 0.0, p.seed * 0.71);
	if (k.tile > 0.0) {
		// Every square is a board of its own, laid across its neighbour.
		let cell = floor(p.place.xz / k.tile + 0.001);
		let own = chance(vec3f(cell, 3.0));
		let across = fract((cell.x + cell.y) * 0.5) > 0.25;
		at = select(at.yxz, at.yzx, across) + vec3f(own * 9.0, own * 5.0, own * 3.0);
	}
	let bent = vec3f(noise(at * 3.1), noise(at * 2.3 + 7.0), 0.0) - 0.5;
	let trunk = at.xz + vec2f(0.21, 0.13) + bent.xy * 0.06 + at.y * 0.05;
	let ring = fract(length(trunk) * k.rings * 10.0 + noise(at * 14.0) * 0.35);
	let late = smoothstep(0.35, 0.92, ring) * (1.0 - smoothstep(0.92, 1.0, ring));
	let long = at * vec3f(160.0, 9.0, 160.0);
	let fibre = noise(long) * 0.62 + noise(long * 3.1) * 0.38;
	let pores = smoothstep(0.62, 0.8, noise(at * vec3f(420.0, 24.0, 420.0)));

	let pale = mix(vec3f(0.80, 0.62, 0.40), vec3f(0.23, 0.115, 0.055), k.tone);
	let deep = mix(vec3f(0.60, 0.40, 0.21), vec3f(0.085, 0.036, 0.016), k.tone);
	var color = mix(pale, deep, late * k.grain);
	color *= 1.0 + (fibre - 0.5) * 0.5 * k.grain;
	color *= 1.0 - pores * 0.35 * k.grain;
	color *= 0.93 + 0.14 * chance(vec3f(p.seed, 1.0, 2.0));
	let rough = 0.62 - 0.3 * k.oil + late * 0.06 + pores * 0.12;
	return SurfaceOut(color, rough, 0.0, k.oil * 0.35, p.normal);
}
