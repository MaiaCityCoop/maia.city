//! Shapes from a few numbers: turned on a lathe, drawn along a line, or a block with soft edges.
use crate::abi::Part;
use std::f32::consts::{FRAC_PI_4, TAU};

pub type P = [f32; 3];
pub fn add(a: P, b: P) -> P {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
pub fn sub(a: P, b: P) -> P {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
pub fn times(a: P, k: f32) -> P {
    [a[0] * k, a[1] * k, a[2] * k]
}
pub fn cross(a: P, b: P) -> P {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
pub fn unit(a: P) -> P {
    let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
    if l > 1e-9 { times(a, 1.0 / l) } else { [0.0, 1.0, 0.0] }
}

#[derive(Default, Clone)]
pub struct Shape {
    pub at: Vec<P>,
    pub normal: Vec<P>,
    pub uv: Vec<[f32; 2]>,
    pub faces: Vec<u32>,
}
impl Shape {
    pub fn put(&mut self, at: P, normal: P, uv: [f32; 2]) -> u32 {
        self.at.push(at);
        self.normal.push(normal);
        self.uv.push(uv);
        self.at.len() as u32 - 1
    }
    pub fn add(&mut self, other: Shape) {
        let first = self.at.len() as u32;
        self.at.extend(other.at);
        self.normal.extend(other.normal);
        self.uv.extend(other.uv);
        self.faces.extend(other.faces.iter().map(|i| i + first));
    }
    pub fn at(mut self, by: P) -> Shape {
        self.at.iter_mut().for_each(|p| *p = add(*p, by));
        self
    }
    /** Turned round the upright axis. */
    pub fn turn(mut self, a: f32) -> Shape {
        let (s, c) = a.sin_cos();
        let t = |p: &mut P| *p = [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s];
        self.at.iter_mut().for_each(t);
        self.normal.iter_mut().for_each(t);
        self
    }
    /** Wider and higher; the normals follow. */
    pub fn stretch(mut self, wide: f32, high: f32) -> Shape {
        self.at.iter_mut().for_each(|p| *p = [p[0] * wide, p[1] * high, p[2] * wide]);
        self.normal.iter_mut().for_each(|n| *n = unit([n[0] / wide, n[1] / high, n[2] / wide]));
        self
    }
    pub fn part(self, material: u32) -> Part {
        let mut corners = Vec::with_capacity(self.at.len() * 8);
        for ((p, n), uv) in self.at.iter().zip(&self.normal).zip(&self.uv) {
            corners.extend(p.iter().chain(n).chain(uv));
        }
        Part { name: 0, material, corners, faces: self.faces }
    }
    /** Two triangles for each step between two rows of `n` corners. */
    fn rows(&mut self, a: u32, b: u32, n: u32) {
        for k in 0..n - 1 {
            self.faces.extend([a + k, b + k, b + k + 1, a + k, b + k + 1, a + k + 1]);
        }
    }
}

/** Points between points, on a soft line through them. */
fn between<const N: usize>(p: &[[f32; N]], i: usize, t: f32) -> [f32; N] {
    let at = |j: isize| p[j.clamp(0, p.len() as isize - 1) as usize];
    let i = i as isize;
    let (a, b, c, d) = (at(i - 1), at(i), at(i + 1), at(i + 2));
    std::array::from_fn(|k| {
        let (u, v) = ((c[k] - a[k]) * 0.5, (d[k] - b[k]) * 0.5);
        let (t2, t3) = (t * t, t * t * t);
        b[k] * (2.0 * t3 - 3.0 * t2 + 1.0) + u * (t3 - 2.0 * t2 + t) + c[k] * (3.0 * t2 - 2.0 * t3) + v * (t3 - t2)
    })
}

/** Turned from a line of (radius, height), bottom first. Where the line bends hard there is an
 * edge, everywhere else it is smooth. */
pub fn lathe(line: &[[f32; 2]], sides: u32) -> Shape {
    let way = |i: usize| (line[i + 1][1] - line[i][1]).atan2(line[i + 1][0] - line[i][0]);
    let bend = |i: usize| {
        let d = (way(i) - way(i - 1)).abs();
        d.min(TAU - d)
    };
    let mut edges = vec![0];
    edges.extend((1..line.len() - 1).filter(|&i| bend(i) > 0.7));
    edges.push(line.len() - 1);
    let mut all = Shape::default();
    for pair in edges.windows(2) {
        let run = &line[pair[0]..=pair[1]];
        let mut dots: Vec<[f32; 2]> = Vec::new();
        for i in 0..run.len() - 1 {
            // As many rings as the line bends there: more would not be seen, only drawn.
            let k = pair[0] + i;
            let bends = [(i > 0).then_some(k), (i + 2 < run.len()).then_some(k + 1)];
            let most = bends.into_iter().flatten().map(&bend).fold(0.0, f32::max);
            let steps = if run.len() > 2 { ((most / 0.2).ceil() as usize).clamp(1, 4) } else { 1 };
            dots.extend((0..steps).map(|s| between(run, i, s as f32 / steps as f32)));
        }
        dots.push(run[run.len() - 1]);
        for (i, d) in dots.iter().enumerate() {
            let (a, b) = (dots[i.saturating_sub(1)], dots[(i + 1).min(dots.len() - 1)]);
            let n = unit([b[1] - a[1], a[0] - b[0], 0.0]);
            for k in 0..=sides {
                let t = k as f32 / sides as f32;
                let (s, c) = (t * TAU).sin_cos();
                all.put([d[0].max(0.0) * s, d[1], d[0].max(0.0) * c], [n[0] * s, n[1], n[0] * c], [t, d[1]]);
            }
            if i > 0 {
                let row = all.at.len() as u32 - 2 * (sides + 1);
                all.rows(row + sides + 1, row, sides + 1);
            }
        }
    }
    all
}

pub fn ball(r: f32, sides: u32) -> Shape {
    let line: Vec<[f32; 2]> = (0..=10)
        .map(|i| {
            let (s, c) = (i as f32 / 10.0 * TAU / 2.0).sin_cos();
            [r * s, -r * c]
        })
        .collect();
    lathe(&line, sides)
}

/** A block round its middle with edges `r` round. */
pub fn block(size: P, r: f32) -> Shape {
    const STEPS: usize = 3;
    let line = |half: f32| {
        let turn = |i: usize| (FRAC_PI_4 * i as f32 / STEPS as f32).tan();
        let low = (0..=STEPS).map(move |i| (-half, -turn(STEPS - i)));
        low.chain((0..=STEPS).map(move |i| (half, turn(i)))).collect::<Vec<_>>()
    };
    let mut all = Shape::default();
    for axis in 0..3 {
        for side in [-1.0, 1.0] {
            let (u, v) = ((axis + 1) % 3, (axis + 2) % 3);
            let (us, vs) = (line(size[u] / 2.0 - r), line(size[v] / 2.0 - r));
            for (i, &(um, ut)) in us.iter().enumerate() {
                for &(vm, vt) in &vs {
                    let (mut mid, mut n) = ([0.0; 3], [0.0; 3]);
                    (mid[axis], mid[u], mid[v]) = (side * (size[axis] / 2.0 - r), um, vm);
                    (n[axis], n[u], n[v]) = (side, ut, vt);
                    let n = unit(n);
                    all.put(add(mid, times(n, r)), n, [um, vm]);
                }
                if i > 0 {
                    let row = all.at.len() as u32 - 2 * vs.len() as u32;
                    let (a, b) = (row, row + vs.len() as u32);
                    if side > 0.0 { all.rows(a, b, vs.len() as u32) } else { all.rows(b, a, vs.len() as u32) }
                }
            }
        }
    }
    all
}

/** Rings along a line in the plane x = 0. Each: height, depth, lean, half its length along the
 * ring's own way, half its thickness. `thin` narrows the back of a ring to a ridge. */
pub fn drawn(rings: &[[f32; 5]], sides: u32, thin: f32) -> Shape {
    const STEPS: usize = 6;
    let mut dots: Vec<[f32; 5]> = Vec::new();
    for i in 0..rings.len() - 1 {
        dots.extend((0..STEPS).map(|s| between(rings, i, s as f32 / STEPS as f32)));
    }
    dots.push(rings[rings.len() - 1]);
    // The end closes: the last ring once more, drawn together.
    for k in [0.75, 0.4, 0.0] {
        let [y, z, lean, h, t] = rings[rings.len() - 1];
        dots.push([y - (1.0 - k) * 0.008, z - (1.0 - k) * 0.006, lean, h * k, t * k]);
    }
    let mut all = Shape::default();
    for (i, &[y, z, lean, h, t]) in dots.iter().enumerate() {
        let (s, c) = lean.sin_cos();
        for k in 0..=sides {
            let u = k as f32 / sides as f32;
            let (across, along) = (u * TAU).sin_cos();
            let ridge = if along > 0.0 { 1.0 - thin * along.powi(3) } else { 1.0 };
            all.put([across * t * ridge, y + along * h * s, z + along * h * c], [0.0; 3], [u, y]);
        }
        if i > 0 {
            let row = all.at.len() as u32 - 2 * (sides + 1);
            all.rows(row + sides + 1, row, sides + 1);
        }
    }
    smooth(&mut all, sides);
    all
}

/** Normals from the faces round each corner; the first and last corner of a ring are one. */
fn smooth(s: &mut Shape, sides: u32) {
    for f in s.faces.chunks_exact(3) {
        let [a, b, c] = [f[0], f[1], f[2]].map(|i| s.at[i as usize]);
        let n = cross(sub(b, a), sub(c, a));
        for &i in f {
            s.normal[i as usize] = add(s.normal[i as usize], n);
        }
    }
    for ring in s.normal.chunks_exact_mut(sides as usize + 1) {
        let seam = add(ring[0], ring[sides as usize]);
        (ring[0], ring[sides as usize]) = (seam, seam);
        ring.iter_mut().for_each(|n| *n = unit(*n));
    }
}
