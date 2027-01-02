//! A program may give a part several times, the finest first: the same thing with fewer and larger faces.
//! Here it is worked out which of these levels a picture needs. All of them are cut into the same cells,
//! so a meadow is fine at one's feet and coarse behind, with no gap between and nothing drawn twice.
use crate::shape::{pieces, Copy1};
use glam::Vec3;
use std::ops::Range;

/** How many pixels the middle one of a level's faces covers at least, and how many it is wide: below
 * that the next level shows the same. A GPU works on four pixels at a time, so a face that covers
 * fewer costs as much as one that covers four. */
const COVERS: f32 = 4.0;
const WIDE: f32 = 0.6;
/** What is not so many pixels wide is not drawn at all. */
const SEEN: f32 = 1.5;
/** A cell is so many metres wide, or more, if there were more than so many across the part. */
const CELL: f32 = 2.5;
const ACROSS: f32 = 14.0;
/** So many of a level's faces are looked at to know how large they are. */
const ASKED: usize = 999;

/** Some faces that lie in one ball, in each level. */
pub struct Cell {
    pub at: Vec3,
    pub reach: f32,
    faces: Vec<Range<u32>>,
}
/** How a part is cut. */
pub struct Levels {
    /** So many metres may a pixel cover before the next level does; the last one has no next. */
    grains: Vec<f32>,
    cells: Vec<Cell>,
    all: Cell,
}
/** Some faces of one level, drawn for copies that stand one after the other. */
#[derive(Debug, PartialEq)]
pub struct Draw {
    pub level: usize,
    pub faces: Range<u32>,
    pub copies: Range<u32>,
}

/** The ball round some corners. */
fn ball(corners: impl Iterator<Item = Vec3> + Clone) -> (Vec3, f32) {
    let ends = (Vec3::INFINITY, Vec3::NEG_INFINITY);
    let (low, high) = corners.clone().fold(ends, |(l, h), c| (l.min(c), h.max(c)));
    let middle = (low + high) / 2.0;
    (middle, corners.map(|c| c.distance(middle)).fold(0.0, f32::max))
}
fn corner(corners: &[f32], i: u32) -> Vec3 {
    Vec3::from_slice(&corners[i as usize * 8..])
}
/** How many metres a pixel may cover before half of these faces are too small for it. */
fn grain(corners: &[f32], faces: &[u32]) -> f32 {
    let step = (faces.len() / 3 / ASKED).max(1);
    let size = |f: &[u32]| {
        let [a, b, c] = [f[0], f[1], f[2]].map(|i| corner(corners, i));
        let twice = (b - a).cross(c - a).length();
        let longest = a.distance(b).max(b.distance(c)).max(c.distance(a)).max(1e-9);
        (twice / 2.0 / COVERS).sqrt().min(twice / longest / WIDE)
    };
    let mut all: Vec<f32> = faces.chunks_exact(3).step_by(step).map(size).collect();
    let middle = all.len() / 2;
    *all.select_nth_unstable_by(middle, f32::total_cmp).1
}

/** Cuts a part: the faces of each of its levels are put in the order of their cells. One that has a
 * single level stays in the order it came in. */
pub fn cut(levels: &mut [(&[f32], Vec<u32>)]) -> Levels {
    let grains = levels.iter().map(|(corners, faces)| grain(corners, faces)).collect();
    let whole = |levels: &[(&[f32], Vec<u32>)]| {
        let (at, reach) = ball(levels.iter().flat_map(|(c, f)| f.iter().map(|i| corner(c, *i))));
        let faces = levels.iter().map(|(_, f)| 0..f.len() as u32).collect();
        Cell { at, reach, faces }
    };
    let all = whole(levels);
    if let [(corners, faces)] = levels {
        let one = |p: crate::shape::Piece| Cell {
            at: p.at,
            reach: p.reach,
            faces: vec![p.faces],
        };
        let cells = pieces(corners, faces).into_iter().map(one).collect();
        return Levels { grains, cells, all };
    }
    let side = CELL.max(all.reach * 2.0 / ACROSS);
    let low = all.at - Vec3::splat(all.reach);
    let row = (all.reach * 2.0 / side) as usize + 1;
    let cell_of = |corners: &[f32], f: &[u32]| {
        let mid = (corner(corners, f[0]) + corner(corners, f[1]) + corner(corners, f[2])) / 3.0;
        let [x, y, z] = ((mid - low) / side).to_array().map(|n| (n as usize).min(row - 1));
        x + row * (y + row * z)
    };
    // For each cell where its faces end, level after level.
    let mut ends = vec![vec![0u32; levels.len()]; row * row * row];
    for (n, (corners, faces)) in levels.iter_mut().enumerate() {
        let mut named: Vec<(usize, [u32; 3])> = faces
            .chunks_exact(3)
            .map(|f| (cell_of(corners, f), [f[0], f[1], f[2]]))
            .collect();
        named.sort_by_key(|f| f.0);
        named.iter().for_each(|f| ends[f.0][n] += 3);
        *faces = named.into_iter().flat_map(|f| f.1).collect();
    }
    let mut from = vec![0u32; levels.len()];
    let mut cells = Vec::new();
    for many in ends.iter().filter(|e| e.iter().any(|n| *n > 0)) {
        let faces: Vec<_> = from.iter().zip(many).map(|(a, n)| *a..a + n).collect();
        from = faces.iter().map(|f| f.end).collect();
        let here = levels.iter().zip(&faces);
        let (at, reach) =
            ball(here.flat_map(|((c, f), on)| f[on.start as usize..on.end as usize].iter().map(|i| corner(c, *i))));
        cells.push(Cell { at, reach, faces });
    }
    Levels { grains, cells, all }
}

impl Levels {
    /** The first level that is not finer than a pixel of so many metres. */
    fn of(&self, pixel: f32) -> usize {
        let fits = self.grains.iter().position(|g| *g >= pixel);
        fits.unwrap_or(self.grains.len() - 1)
    }
    /** What is drawn for some copies, each with its number. `look` answers for a ball in the world how
     * many metres a pixel covers there, or nothing where none of it is in the picture. */
    pub fn draws<'a>(
        &self,
        copies: impl Iterator<Item = (u32, &'a Copy1)>,
        look: impl Fn(Vec3, f32) -> Option<f32>,
    ) -> Vec<Draw> {
        let mut all = Vec::new();
        for (n, copy) in copies {
            let size = copy.at[3].abs().max(1e-6);
            let seen = |c: &Cell| {
                let (at, reach) = copy.ball(c.at, c.reach);
                let pixel = look(at, reach).filter(|p| reach * 2.0 >= p * SEEN)?;
                Some(self.of(pixel / size))
            };
            let Some(finest) = seen(&self.all) else { continue };
            let last = self.grains.len() - 1;
            let first = all.len();
            let mut put = |level: usize, faces: &Range<u32>| {
                let before: &mut [Draw] = &mut all[first..];
                match before
                    .iter_mut()
                    .find(|d| d.level == level && d.faces.end == faces.start)
                {
                    _ if faces.is_empty() => {}
                    Some(before) => before.faces.end = faces.end,
                    None => all.push(Draw {
                        level,
                        faces: faces.clone(),
                        copies: n..n + 1,
                    }),
                }
            };
            if last > 0 && finest == last {
                put(last, &self.all.faces[last]);
                continue;
            }
            for cell in &self.cells {
                if let Some(level) = seen(cell) {
                    put(level, &cell.faces[level]);
                }
            }
        }
        together(all)
    }
    /** All of every level, for copies of these numbers. */
    pub fn whole(&self, copies: Range<u32>) -> Vec<Draw> {
        let one = |(level, faces): (usize, &Range<u32>)| Draw {
            level,
            faces: faces.clone(),
            copies: copies.clone(),
        };
        self.all.faces.iter().enumerate().map(one).collect()
    }
}
/** Level by level, and the same faces of copies that stand one after the other as one draw. */
fn together(mut all: Vec<Draw>) -> Vec<Draw> {
    all.sort_by_key(|d| (d.level, d.faces.start, d.faces.end, d.copies.start));
    all.dedup_by(|next, d| {
        let same = d.level == next.level && d.faces == next.faces && d.copies.end == next.copies.start;
        if same {
            d.copies.end = next.copies.end;
        }
        same
    });
    all
}

#[cfg(test)]
mod tests {
    use super::*;

    /** A field of upright triangles, `many` a side, each `wide` metres wide and high. */
    fn field(many: u32, across: f32, wide: f32) -> (Vec<f32>, Vec<u32>) {
        let mut corners = Vec::new();
        for i in 0..many * many {
            let [x, z] = [i % many, i / many].map(|n| (n as f32 + 0.5) / many as f32 * across - across / 2.0);
            for (dx, y) in [(0.0, 0.0), (wide, 0.0), (0.0, wide)] {
                corners.extend([x + dx, y, z, 0.0, 0.0, 1.0, 0.0, 0.0]);
            }
        }
        (corners, (0..many * many * 3).collect())
    }
    fn copy(x: f32, size: f32) -> Copy1 {
        Copy1 {
            at: [x, 0.0, 0.0, size],
            turn: [0.0, 0.0, 0.0, 1.0],
            seed: 0.0,
        }
    }
    fn meadow() -> (Levels, [Vec<u32>; 2]) {
        let [(a, fine), (b, coarse)] = [field(60, 30.0, 0.02), field(15, 30.0, 0.08)];
        let mut all = [(&a[..], fine), (&b[..], coarse)];
        let cut = cut(&mut all);
        (cut, all.map(|(_, faces)| faces))
    }
    /** An eye at the middle for which a pixel grows by so much with each metre. */
    fn eye(by: f32) -> impl Fn(Vec3, f32) -> Option<f32> {
        move |at, reach| Some((at.length() - reach).max(0.0) * by)
    }
    fn faces(draws: &[Draw], level: usize) -> u32 {
        draws
            .iter()
            .filter(|d| d.level == level)
            .map(|d| d.faces.len() as u32 * d.copies.len() as u32)
            .sum()
    }

    #[test]
    fn a_wide_part_is_fine_close_by_and_coarse_behind_and_nothing_is_missing() {
        let (levels, [fine, coarse]) = meadow();
        assert_eq!((fine.len(), coarse.len()), (60 * 60 * 3, 15 * 15 * 3));
        let draws = levels.draws([(0, &copy(0.0, 1.0))].into_iter(), eye(0.003));
        let (near, far) = (faces(&draws, 0), faces(&draws, 1));
        assert!(near > 0 && far > 0, "{near} {far}");
        // Each cell is drawn in one level and in no other: together they cover the field once.
        let share = near as f32 / fine.len() as f32 + far as f32 / coarse.len() as f32;
        assert!((share - 1.0).abs() < 0.05, "{share}");
    }
    #[test]
    fn a_picture_without_far_places_takes_the_finest_and_one_from_afar_the_coarsest() {
        let (levels, [fine, coarse]) = meadow();
        let all = |by: f32| levels.draws([(3, &copy(0.0, 1.0))].into_iter(), |_, _| Some(by));
        assert_eq!(
            all(0.001),
            [Draw {
                level: 0,
                faces: 0..fine.len() as u32,
                copies: 3..4
            }]
        );
        assert_eq!(
            all(0.5),
            [Draw {
                level: 1,
                faces: 0..coarse.len() as u32,
                copies: 3..4
            }]
        );
        // A copy twice as large is fine twice as far.
        let at = |size: f32| levels.draws([(0, &copy(0.0, size))].into_iter(), |_, _| Some(0.01))[0].level;
        assert_eq!((at(1.0), at(2.0)), (1, 0));
    }
    #[test]
    fn copies_beside_each_other_are_one_draw_and_what_is_not_seen_is_none() {
        let (levels, [_, coarse]) = meadow();
        let copies = [copy(0.0, 1.0), copy(50.0, 1.0), copy(100.0, 1.0), copy(150.0, 1.0)];
        let far = || (7..).zip(&copies);
        let end = coarse.len() as u32;
        assert_eq!(
            levels.draws(far(), |_, _| Some(0.5)),
            [Draw {
                level: 1,
                faces: 0..end,
                copies: 7..11
            }]
        );
        let some = levels.draws(far(), |at, _| (at.x > 75.0).then_some(0.5));
        assert_eq!(
            some,
            [Draw {
                level: 1,
                faces: 0..end,
                copies: 9..11
            }]
        );
        // Smaller than a pixel.
        assert_eq!(levels.draws(far(), |_, _| Some(60.0)), []);
    }
    #[test]
    fn a_part_of_one_level_keeps_its_order_and_its_pieces() {
        let (corners, faces) = field(60, 30.0, 0.02);
        let mut one = [(&corners[..], faces.clone())];
        let levels = cut(&mut one);
        assert_eq!(one[0].1, faces);
        let draws = levels.draws([(0, &copy(0.0, 1.0))].into_iter(), |at, reach| {
            (at.z + reach > 16.0).then_some(0.5)
        });
        assert_eq!(draws.len(), 1);
        assert!(draws[0].faces.start > 0 && draws[0].faces.end == faces.len() as u32);
    }
    #[test]
    fn thin_faces_are_too_small_sooner_than_square_ones() {
        // Both cover two square centimetres.
        let of = |w: f32, h: f32| {
            let corners = [[0.0, 0.0], [w, 0.0], [0.0, h]].map(|[x, y]| [x, y, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0]);
            grain(&corners.concat(), &[0, 1, 2])
        };
        let (square, thin) = (of(0.02, 0.02), of(0.002, 0.2));
        assert!((square - 0.00707).abs() < 1e-4, "{square}");
        assert!((thin - 0.00333).abs() < 1e-4, "{thin}");
    }
    #[test]
    fn all_of_it_is_every_level() {
        let (levels, [fine, coarse]) = meadow();
        let all = levels.whole(2..5);
        assert_eq!(
            (faces(&all, 0), faces(&all, 1)),
            (fine.len() as u32 * 3, coarse.len() as u32 * 3)
        );
    }
}
