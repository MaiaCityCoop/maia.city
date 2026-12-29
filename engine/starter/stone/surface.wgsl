// Stone: soft clouds, fine grit, and veins where two clouds meet.
fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
	let at = p.place / k.size + p.seed * 2.3;
	let cloud = layers(at * 2.0);
	var vein = 0.0;
	if (k.veins > 0.0) {
		// Bent by the cloud, which is there already, and across it by one noise more.
		let bent = at * 1.6 + vec3f(cloud, noise(at * 3.0 + 9.0), 1.0 - cloud) * 1.4;
		vein = pow(1.0 - abs(noise(bent) * 2.0 - 1.0), 14.0) * k.veins;
	}
	let grit = chance(floor(p.place * 700.0)) - 0.5;
	let base = mix(vec3f(0.035, 0.037, 0.042), vec3f(0.62, 0.585, 0.53), k.tone);
	let line = mix(vec3f(0.55, 0.52, 0.47), vec3f(0.30, 0.28, 0.27), k.tone);
	let color = mix(base * (0.8 + 0.4 * cloud), line, vein) * (1.0 + grit * 0.12);
	return SurfaceOut(color, mix(0.92, 0.16, k.polish), 0.0, k.polish * 0.4, p.normal);
}
