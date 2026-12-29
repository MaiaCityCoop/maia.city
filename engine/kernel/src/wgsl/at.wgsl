// What a look's pass is told. `fn pass_(p: At, k: Look) -> vec4f` answers one pixel of a picture as
// large as its contract says; the last pass is what is shown. It reads the scene and earlier
// passes by these functions; a pass that was left out reads as zeros everywhere:
//   color_at, far_at (1000: the sky), normal_at, rough_at, metal_at, made(which, uv)
//   way_at (from the eye), place_at, seen_from (a place's uv and distance; distance -1: behind)
//   picture (a photograph the look names: which, uv, how many times halved)
//   eye_place, focus (metres to what the camera looks at), sky_strength, second (the world's), the look's own sky
struct At {
	uv: vec2f,
	pixel: vec2f,
	/// One pixel's size in uv.
	texel: vec2f,
}
