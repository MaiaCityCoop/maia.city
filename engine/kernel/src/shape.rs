//! Shapes and places as programs give them, checked before they are bytes on the GPU.
use glam::Vec3;

/** Corners and faces of one shape at most, and places in one picture. */
const CORNERS: usize = 2_000_000;
pub const PLACES: usize = 100_000;

/** How far a shape reaches from its own zero. */
pub fn reach(corners: &[f32], faces: &[u32]) -> Result<f32, String> {
    let n = corners.len() / 8;
    if corners.len() % 8 != 0 || faces.len() % 3 != 0 || n == 0 || faces.is_empty() {
        return Err("a shape has 8 numbers for each corner and 3 corners for each face".into());
    }
    if n > CORNERS || faces.len() > CORNERS * 3 {
        return Err(format!("a shape has at most {CORNERS} corners"));
    }
    if !corners.iter().all(|c| c.is_finite()) {
        return Err("a corner is not a number".into());
    }
    if faces.iter().any(|&i| i as usize >= n) {
        return Err("a face names a corner that is not there".into());
    }
    Ok(corners
        .chunks_exact(8)
        .map(|c| Vec3::new(c[0], c[1], c[2]).length())
        .fold(0.0, f32::max))
}

#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
pub struct Copy1 {
    pub at: [f32; 4],
    pub turn: [f32; 4],
    pub seed: f32,
}
pub struct Place {
    pub part: u32,
    pub material: u32,
    /** It stands round everything, as a hall does: the sun shines through it, and it does not count
     * for how far the sun looks. */
    pub around: bool,
    pub copy: Copy1,
}

pub fn places(numbers: &[f32]) -> Result<Vec<Place>, String> {
    if numbers.len() % 12 != 0 || numbers.len() / 12 > PLACES {
        return Err(format!("a place has 12 numbers, and there are at most {PLACES}"));
    }
    if !numbers.iter().all(|n| n.is_finite()) {
        return Err("a place is not a number".into());
    }
    let place = |p: &[f32]| Place {
        part: p[0] as u32,
        material: p[1] as u32,
        around: p[11] > 0.5,
        copy: Copy1 {
            at: [p[2], p[3], p[4], p[9]],
            turn: [p[5], p[6], p[7], p[8]],
            seed: p[10],
        },
    };
    let mut all: Vec<Place> = numbers.chunks_exact(12).map(place).collect();
    all.sort_by_key(|p| (p.material, p.part));
    Ok(all)
}

/** Neighbours with the same part and material: one draw each. */
pub fn runs(places: &[Place]) -> Vec<std::ops::Range<usize>> {
    let mut from = 0;
    places
        .chunk_by(|a, b| (a.part, a.material) == (b.part, b.material))
        .map(|run| {
            from += run.len();
            from - run.len()..from
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shapes_are_checked() {
        let corners = [0.0, 3.0, 4.0, 0.0, 1.0, 0.0, 0.0, 0.0];
        assert_eq!(reach(&corners, &[0, 0, 0]), Ok(5.0));
        assert!(reach(&corners, &[0, 0, 1]).is_err());
        assert!(reach(&corners[..7], &[0, 0, 0]).is_err());
        assert!(reach(&[f32::NAN; 8], &[0, 0, 0]).is_err());
    }
    #[test]
    fn places_are_put_together_by_material() {
        let one = |part: f32, material: f32| [part, material, 0., 0., 0., 0., 0., 0., 1., 1., 0., 0.];
        let all = places(&[one(1., 2.), one(0., 1.), one(0., 2.)].concat()).unwrap();
        assert_eq!(
            all.iter().map(|p| (p.material, p.part)).collect::<Vec<_>>(),
            [(1, 0), (2, 0), (2, 1)]
        );
        assert!(places(&[0.0; 11]).is_err());
    }
    #[test]
    fn the_last_number_of_a_place_says_that_it_is_around() {
        let mut one = [0.0; 12];
        assert!(!places(&one).unwrap()[0].around);
        one[11] = 1.0;
        assert!(places(&one).unwrap()[0].around);
    }
}
