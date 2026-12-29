struct World {
	clip: mat4x4f,
	sun_clip: mat4x4f,
	unclip: mat4x4f,
	eye: vec4f,
	sun: vec4f,
	sun_color: vec4f,
	/// The sky's strength; how far away the camera looks; the world's second.
	sky: vec4f,
	/// Brightness, the picture's width and height, how far everything reaches.
	fade: vec4f,
}
