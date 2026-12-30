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

/** The faces to draw when only what is turned to the eye is drawn: each runs round the way its corners'
 * normals look. A shape with an open edge can be seen from behind and has each face both ways; one
 * that is closed cannot, and its far side costs nothing. */
pub fn turned(corners: &[f32], faces: &[u32]) -> Vec<u32> {
    let at = |i: u32, from: usize| Vec3::from_slice(&corners[i as usize * 8 + from..]);
    let out = |f: &[u32]| {
        let across = (at(f[1], 0) - at(f[0], 0)).cross(at(f[2], 0) - at(f[0], 0));
        let normal = at(f[0], 3) + at(f[1], 3) + at(f[2], 3);
        if across.dot(normal) < 0.0 {
            [f[0], f[2], f[1]]
        } else {
            [f[0], f[1], f[2]]
        }
    };
    let mut all: Vec<u32> = faces.chunks_exact(3).flat_map(out).collect();
    // In a closed shape every edge is walked once each way, so all of them together come to zero.
    let open = all.chunks_exact(3).fold(0u64, |sum, f| {
        let [a, b, c] = [f[0], f[1], f[2]].map(|i| named(at(i, 0)));
        let edge = |a: u64, b: u64| mixed(a ^ b.rotate_left(32)).wrapping_sub(mixed(b ^ a.rotate_left(32)));
        sum.wrapping_add(edge(a, b))
            .wrapping_add(edge(b, c))
            .wrapping_add(edge(c, a))
    });
    if open != 0 {
        let back: Vec<u32> = all.chunks_exact(3).flat_map(|f| [f[0], f[2], f[1]]).collect();
        all.extend(back);
    }
    all
}
/** A number for a place, the same for corners less than a hair apart. */
fn named(at: Vec3) -> u64 {
    (at * 8192.0)
        .round()
        .to_array()
        .iter()
        .fold(1, |sum, v| mixed(sum ^ (*v as i64 as u64)))
}
fn mixed(n: u64) -> u64 {
    let n = (n ^ (n >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    let n = (n ^ (n >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    n ^ (n >> 31)
}

/** So many faces together are drawn or left out. */
const TOGETHER: usize = 2048;
/** Some faces of a shape, one after the other as they were given, and the ball they lie in: a
 * program that gives neighbours one after the other pays only for those that are in the picture. */
pub struct Piece {
    pub faces: std::ops::Range<u32>,
    pub at: Vec3,
    pub reach: f32,
}
/** `front`: no piece goes over from the first so many corners of faces to those after them. */
pub fn pieces(corners: &[f32], faces: &[u32], front: usize) -> Vec<Piece> {
    let at = |i: &u32| Vec3::from_slice(&corners[*i as usize * 8..]);
    let (first, back) = faces.split_at(front);
    let mut from = 0;
    first
        .chunks(TOGETHER * 3)
        .chain(back.chunks(TOGETHER * 3))
        .map(|some| {
            let (low, high) = some
                .iter()
                .map(at)
                .fold((Vec3::INFINITY, Vec3::NEG_INFINITY), |(l, h), c| (l.min(c), h.max(c)));
            let middle = (low + high) / 2.0;
            let reach = some.iter().map(|i| at(i).distance(middle)).fold(0.0, f32::max);
            from += some.len() as u32;
            Piece {
                faces: from - some.len() as u32..from,
                at: middle,
                reach,
            }
        })
        .collect()
}

#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
pub struct Copy1 {
    pub at: [f32; 4],
    pub turn: [f32; 4],
    pub seed: f32,
}
impl Copy1 {
    /** Where a ball of the part is in the world. */
    pub fn ball(&self, at: Vec3, reach: f32) -> (Vec3, f32) {
        let [x, y, z, size] = self.at;
        let turned = glam::Quat::from_array(self.turn) * (at * size);
        (Vec3::new(x, y, z) + turned, reach * size.abs())
    }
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
    fn a_closed_shape_shows_its_outside_and_an_open_one_both_sides() {
        let corner = |p: [f32; 3]| [p[0], p[1], p[2], p[0] - 0.2, p[1] - 0.2, p[2] - 0.2, 0.0, 0.0];
        let corners = [[0., 0., 0.], [1., 0., 0.], [0., 1., 0.], [0., 0., 1.]]
            .map(corner)
            .concat();
        // The second one runs the wrong way round.
        let faces = [0, 2, 1, 0, 3, 1, 0, 3, 2, 1, 2, 3];
        assert_eq!(turned(&corners, &faces), [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]);
        assert_eq!(turned(&corners, &faces[..9]).len(), 18);
        assert_eq!(turned(&corners, &faces[9..]), [1, 2, 3, 1, 3, 2]);
    }
    #[test]
    fn a_shape_is_drawn_in_pieces_of_neighbours() {
        // A row of triangles, a metre from one to the next.
        let n = TOGETHER as u32 + 10;
        let corners: Vec<f32> = (0..n * 3)
            .flat_map(|i| [(i / 3) as f32, (i % 3) as f32, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0])
            .collect();
        let faces: Vec<u32> = (0..n * 3).collect();
        let all = pieces(&corners, &faces, faces.len());
        let ends: Vec<_> = all.iter().map(|p| p.faces.clone()).collect();
        assert_eq!(ends, [0..TOGETHER as u32 * 3, TOGETHER as u32 * 3..n * 3]);
        assert_eq!(all[1].at, Vec3::new(TOGETHER as f32 + 4.5, 1.0, 0.0));
        assert!((4.5..5.0).contains(&all[1].reach));
        // None goes over from the front to what is only its back.
        assert_eq!(pieces(&corners, &faces, 30)[0].faces, 0..30);
        let turned = Copy1 {
            at: [1.0, 0.0, 0.0, 2.0],
            turn: [0.0, 1.0, 0.0, 0.0],
            seed: 0.0,
        };
        let (at, reach) = turned.ball(Vec3::new(3.0, 1.0, 0.0), 0.5);
        assert!(at.distance(Vec3::new(-5.0, 2.0, 0.0)) < 1e-5 && reach == 1.0);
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
