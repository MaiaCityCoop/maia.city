struct World {
	clip: mat4x4f,
	sun_clip: mat4x4f,
	/// Turns a place in the picture (x, y, -1 to 1) into the way the camera looks there.
	ways: mat4x4f,
	eye: vec4f,
	sun: vec4f,
	sun_color: vec4f,
	/// The sky's strength; how far away the camera looks; the world's second.
	sky: vec4f,
	/// Brightness, the picture's width and height, how far everything reaches.
	fade: vec4f,
	/// The piece of the sun's picture that stands beside it, larger: its middle, how many times (0: none).
	near: vec4f,
}
@group(0) @binding(0) var<uniform> world: World;
