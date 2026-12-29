//! What every shader knows of the moment: the camera, the sun, the picture's size.
use glam::{Mat4, Vec3};

pub struct Light {
    pub height: f32,
    pub turn: f32,
    pub strength: f32,
    pub warmth: f32,
    pub sky: f32,
    pub floor: u32,
}
/** What wgsl/world.wgsl calls World. */
#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
pub struct World {
    clip: Mat4,
    sun_clip: Mat4,
    unclip: Mat4,
    eye: [f32; 4],
    sun: [f32; 4],
    sun_color: [f32; 4],
    sky: [f32; 4],
    fade: [f32; 4],
}
/** `r`: how far everything that stands there reaches. */
pub fn world(camera: &[f32], size: [u32; 2], l: &Light, r: f32) -> World {
    let eye = Vec3::from_slice(camera);
    let to = Vec3::from_slice(&camera[3..]);
    let up = if (to - eye).normalize_or_zero().y.abs() > 0.999 {
        Vec3::Z
    } else {
        Vec3::Y
    };
    let [width, height] = size.map(|n| n as f32);
    let fov = camera[6].clamp(1.0, 150.0).to_radians();
    let clip = Mat4::perspective_rh(fov, width / height, 0.02, 400.0) * Mat4::look_at_rh(eye, to, up);

    let (h, t) = (l.height.to_radians(), l.turn.to_radians());
    let sun = Vec3::new(h.cos() * t.sin(), h.sin(), h.cos() * t.cos());
    // The sun looks at everything that stands there, and at no more, so its picture is sharp.
    let sun_up = if h.sin() > 0.99 { Vec3::Z } else { Vec3::Y };
    let sun_clip =
        Mat4::orthographic_rh(-r, r, -r, r, 0.0, r * 4.0) * Mat4::look_at_rh(sun * r * 2.0, Vec3::ZERO, sun_up);
    let warm = Vec3::ONE.lerp(Vec3::new(1.0, 0.72, 0.42), l.warmth.clamp(0.0, 1.0)) * l.strength;
    World {
        clip,
        sun_clip,
        unclip: clip.inverse(),
        eye: eye.extend(1.0).into(),
        sun: sun.extend(0.0).into(),
        sun_color: warm.extend(0.0).into(),
        sky: [l.sky, (to - eye).length(), camera[8], 0.0],
        fade: [camera[7].clamp(0.0, 1.0), width, height, r.max(4.0)],
    }
}
