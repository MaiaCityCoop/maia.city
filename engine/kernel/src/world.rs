//! What every shader knows of the moment: the camera, the sun, the picture's size.
use glam::{Mat4, Vec3, Vec4, Vec4Swizzles};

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
    pub sun_clip: Mat4,
    /** The way that each place of the picture looks, from the camera's own axes: an inverted clip is
     * metres off at a far floor. */
    ways: Mat4,
    eye: [f32; 4],
    sun: [f32; 4],
    sun_color: [f32; 4],
    sky: [f32; 4],
    fade: [f32; 4],
    /** Of the sun's picture the piece that it draws again, larger: its middle, and how many times
     * larger; 0 is none. */
    pub near: [f32; 4],
}
/** Less than this many times larger is not worth drawing twice; more shows no more. */
const WORTH: f32 = 1.4;
const MOST: f32 = 12.0;
/** The piece of the sun's picture that this camera looks at: as wide as what it sees where it is
 * sharp, corner to corner, and a little more. */
fn near(camera: &[f32], aspect: f32, sun_clip: &Mat4, r: f32) -> [f32; 4] {
    let (eye, to) = (Vec3::from_slice(camera), Vec3::from_slice(&camera[3..]));
    let half = (to - eye).length() * (camera[6].clamp(1.0, 150.0).to_radians() / 2.0).tan();
    let larger = r / (half * aspect.hypot(1.0) * 1.15).max(0.001);
    let at = sun_clip.project_point3(to);
    let on = if larger < WORTH { 0.0 } else { larger.min(MOST) };
    [at.x, at.y, on, 0.0]
}
/** How many metres one dot of the sun's picture covers, where that is `side` dots wide and is looked at
 * softly, two dots at a time: of all that stands there, and of the piece that is drawn larger. */
pub fn sun_dots(w: &World, r: f32, side: f32) -> [f32; 2] {
    let dot = 4.0 * r / side;
    [dot, dot / w.near[2].max(1.0)]
}
/** Whether something at `at`, reaching `reach` around it, throws its shadow into that piece. */
pub fn in_near(w: &World, r: f32, at: Vec3, reach: f32) -> bool {
    let c = w.sun_clip.project_point3(at);
    let far = 1.0 / w.near[2] + reach / r;
    w.near[2] > 0.0 && (c.x - w.near[0]).abs() < far && (c.y - w.near[1]).abs() < far
}
/** What the camera sees. */
pub struct Sight {
    /** Its sides, looking inwards. */
    sides: [Vec4; 5],
    eye: Vec3,
    /** How many metres a pixel covers, for each metre it is away. */
    fine: f32,
}
pub fn sight(w: &World) -> Sight {
    let [x, y, z, all] = [0, 1, 2, 3].map(|n| w.clip.row(n));
    Sight {
        sides: [all + x, all - x, all + y, all - y, z].map(|side| side / side.xyz().length().max(1e-9)),
        eye: Vec3::from_slice(&w.eye),
        fine: 2.0 * w.ways.y_axis.xyz().length() / w.fade[2],
    }
}
impl Sight {
    /** How many metres a pixel covers where a ball is nearest; nothing if none of it is in the picture. */
    pub fn pixel(&self, at: Vec3, reach: f32) -> Option<f32> {
        let seen = self.sides.iter().all(|side| side.dot(at.extend(1.0)) >= -reach);
        seen.then(|| (at.distance(self.eye) - reach).max(0.0) * self.fine)
    }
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
    let view = Mat4::look_at_rh(eye, to, up);
    let clip = Mat4::perspective_rh(fov, width / height, 0.02, 400.0) * view;
    let high = (fov * 0.5).tan();
    let ways = Mat4::from_cols(
        view.row(0) * high * width / height,
        view.row(1) * high,
        Vec4::ZERO,
        -view.row(2),
    );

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
        ways,
        eye: eye.extend(1.0).into(),
        sun: sun.extend(0.0).into(),
        sun_color: warm.extend(0.0).into(),
        sky: [l.sky, (to - eye).length(), camera[8], 0.0],
        fade: [camera[7].clamp(0.0, 1.0), width, height, r.max(4.0)],
        near: near(camera, width / height, &sun_clip, r),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const SUN: Light = Light {
        height: 40.0,
        turn: 30.0,
        strength: 3.0,
        warmth: 0.3,
        sky: 1.0,
        floor: 0,
    };
    /** Where a place stands in the sun's larger piece: inside it from -1 to 1. */
    fn on(w: &World, at: Vec3) -> [f32; 2] {
        let c = w.sun_clip.project_point3(at);
        [(c.x - w.near[0]) * w.near[2], (c.y - w.near[1]) * w.near[2]]
    }
    #[test]
    fn a_close_picture_gets_its_shadows_larger() {
        // A king's collar, half a metre away, in a hall that reaches four metres.
        let camera = [0.4, 0.8, 0.3, 0.0, 0.7, 0.0, 30.0, 1.0, 0.0];
        let w = world(&camera, [1920, 1080], &SUN, 4.0);
        assert!(w.near[2] > 8.0, "{:?}", w.near);
        let to = Vec3::new(0.0, 0.7, 0.0);
        assert!(on(&w, to).iter().all(|c| c.abs() < 1e-3));
        // Everything in the picture at that distance is in it, and what stands far off is not.
        for corner in [[0.0, 0.13, 0.0], [0.14, 0.0, -0.18], [-0.14, 0.0, 0.18]] {
            assert!(on(&w, to + Vec3::from(corner)).iter().all(|c| c.abs() < 1.0));
        }
        assert!(in_near(&w, 4.0, Vec3::new(0.3, 0.0, 0.0), 0.4));
        assert!(!in_near(&w, 4.0, Vec3::new(-2.0, 0.0, 2.0), 0.4));
        // Towards the sun it does not matter how far.
        let sun = Vec3::new(w.sun[0], w.sun[1], w.sun[2]);
        assert!(in_near(&w, 4.0, to + sun * 3.0, 0.1));
        let [all, close] = sun_dots(&w, 4.0, 2048.0);
        assert!(all == 16.0 / 2048.0 && (all / close - w.near[2]).abs() < 1e-3);
    }
    #[test]
    fn what_is_beside_or_behind_the_camera_is_not_seen() {
        // It looks down -z, 90 degrees high and wide.
        let w = world(&[0.0, 1.0, 0.0, 0.0, 1.0, -1.0, 90.0, 1.0, 0.0], [100, 100], &SUN, 4.0);
        let pixel = |x: f32, y: f32, z: f32, reach: f32| sight(&w).pixel(Vec3::new(x, y, z), reach);
        let sees = |x: f32, y: f32, z: f32, reach: f32| pixel(x, y, z, reach).is_some();
        assert!(sees(0.0, 1.0, -5.0, 0.1) && sees(4.8, 1.0, -5.0, 0.1) && sees(0.0, 1.0, -300.0, 0.1));
        assert!(!sees(0.0, 1.0, 5.0, 1.0) && !sees(6.0, 1.0, -5.0, 0.1) && !sees(0.0, 7.0, -5.0, 0.1));
        // One that reaches into the picture is drawn, and one that the camera stands in.
        assert!(sees(6.0, 1.0, -5.0, 1.0) && sees(0.0, 1.0, 5.0, 20.0));
        // A hundred pixels for the ten metres that are in the picture five metres away.
        assert!((pixel(0.0, 1.0, -6.0, 1.0).unwrap() - 0.1).abs() < 1e-5);
        assert_eq!(pixel(0.0, 1.0, 5.0, 20.0), Some(0.0));
    }
    #[test]
    fn a_pixel_looks_the_way_it_shows_even_far_off() {
        // From 255 metres a floor still lies within a millimetre: looks ask how high a place is.
        for camera in [
            [0.0, 170.0, 190.0, 0.0, 0.0, 0.0, 90.0, 1.0, 0.0],
            [3.0, 1.0, 7.0, 0.5, 0.9, 0.2, 40.0, 1.0, 0.0],
        ] {
            let w = world(&camera, [320, 180], &SUN, 4.0);
            let eye = Vec3::from_slice(&camera);
            for at in [Vec3::new(1.5, 0.0, 2.0), Vec3::new(-3.0, 0.0, -1.0), Vec3::ZERO] {
                let on = w.clip.project_point3(at);
                let way = (w.ways * Vec4::new(on.x, on.y, 1.0, 1.0)).xyz().normalize();
                let off = eye + way * (at - eye).length() - at;
                assert!(off.length() < 1e-3, "{off}");
                assert!(off.y.abs() < 5e-4, "{off}");
            }
        }
    }
    #[test]
    fn a_picture_of_everything_draws_its_shadows_once() {
        let w = world(&[0.0, 5.0, 8.0, 0.0, 0.0, 0.0, 50.0, 1.0, 0.0], [1920, 1080], &SUN, 4.0);
        assert_eq!(w.near[2], 0.0);
        assert!(!in_near(&w, 4.0, Vec3::ZERO, 1.0));
    }
}
