// What a look's light is told. It answers how much light comes from a surface, without limit
// above, and what the sky shows towards `d`, softer the rougher the surface that asks:
//   fn sky(d: vec3f, rough: f32, strength: f32, k: Look) -> vec3f
//   fn light(s: Lit, k: Look) -> vec3f
// It may also say what the sun never reaches, with `sun_light` still 0. No shadow is looked up there:
//   fn takes_sun(s: Lit, k: Look) -> bool
// A light is asked once for each surface in a pixel, over the whole picture, and has no neighbour: of all
// derivatives it has `fwidth` alone, which answers how much dot(shape, eye) changes within this pixel.
struct Lit {
	color: vec3f,
	rough: f32,
	metal: f32,
	coat: f32,
	/// The surface's own, with its grain, and the shape's.
	normal: vec3f,
	shape: vec3f,
	/// In the world, metres; the way to the eye and how far it is.
	world: vec3f,
	eye: vec3f,
	far: f32,
	/// The way to the sun and its light here, already in shadow or not.
	sun: vec3f,
	sun_light: vec3f,
	/// The sky's strength, and how far everything reaches.
	sky: f32,
	reach: f32,
	/// The world's second, for light that is not still.
	now: f32,
}
