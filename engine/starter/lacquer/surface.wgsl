// Many thin coats of colour under a clear one, dull where hands have been.
fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
	let worn = smoothstep(1.0 - k.wear, 1.15 - k.wear * 0.6, layers(p.place * 11.0 + p.seed));
	let color = vec3f(k.red, k.green, k.blue) * (0.94 + 0.12 * noise(p.place * 40.0 + p.seed));
	return SurfaceOut(mix(color, color * 1.5 + 0.03, worn), 0.35 + worn * 0.3, 0.0, 1.0 - worn * 0.8, p.normal);
}
