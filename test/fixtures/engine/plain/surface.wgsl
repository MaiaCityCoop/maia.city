// The same tone everywhere.
fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
	return SurfaceOut(vec3f(k.tone), 0.6, 0.0, 0.0, p.normal);
}
