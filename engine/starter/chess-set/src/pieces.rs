//! The six pieces, each standing on its zero and looking to the back of the board (-z).
use crate::abi::Input;
use crate::shape::{ball, block, drawn, lathe, Shape};
use std::f32::consts::{FRAC_PI_2, TAU};

type Line = Vec<[f32; 2]>;

/** The foot all pieces share, up to where each goes its own way. */
fn foot(r: f32) -> Line {
    let mut l = vec![[0.0, 0.0], [r * 0.96, 0.0], [r, 0.008], [r, 0.036]];
    l.extend([[r * 0.97, 0.052], [r * 0.88, 0.062], [r * 0.86, 0.07], [r * 0.9, 0.082], [r * 0.88, 0.1]]);
    l.extend([[r * 0.76, 0.125], [r * 0.62, 0.155]]);
    l
}
/** A ring round the neck, `r` wide at `y`. */
fn collar(l: &mut Line, r: f32, y: f32) {
    l.extend([[r * 0.72, y - 0.018], [r * 0.95, y - 0.012], [r, y - 0.002], [r * 0.95, y + 0.008], [r * 0.7, y + 0.014]]);
}
fn globe(l: &mut Line, r: f32, y: f32, from: f32) {
    for i in 0..=8 {
        let a = from + (FRAC_PI_2 - from) * i as f32 / 8.0;
        l.push([(r * a.cos()).max(0.0), y + r * a.sin()]);
    }
}
/** `n` of something round the axis, `r` from it. */
fn round(all: &mut Shape, n: u32, r: f32, y: f32, one: &Shape) {
    for i in 0..n {
        let a = i as f32 * TAU / n as f32;
        all.add(one.clone().at([0.0, 0.0, r]).turn(a).at([0.0, y, 0.0]));
    }
}

fn pawn(sides: u32) -> Shape {
    let mut l = foot(0.125);
    l.extend([[0.05, 0.22], [0.04, 0.3], [0.039, 0.335]]);
    collar(&mut l, 0.077, 0.375);
    globe(&mut l, 0.07, 0.448, -0.95);
    lathe(&l, sides)
}
fn rook(sides: u32) -> Shape {
    let mut l = foot(0.145);
    l.extend([[0.078, 0.22], [0.069, 0.32], [0.068, 0.4]]);
    collar(&mut l, 0.098, 0.43);
    l.extend([[0.08, 0.455], [0.094, 0.475], [0.102, 0.5], [0.102, 0.535], [0.072, 0.535], [0.07, 0.5], [0.0, 0.498]]);
    let mut all = lathe(&l, sides);
    round(&mut all, 6, 0.0855, 0.553, &block([0.058, 0.052, 0.032], 0.006));
    all
}
fn bishop(sides: u32) -> Shape {
    let mut l = foot(0.145);
    l.extend([[0.058, 0.24], [0.045, 0.36], [0.041, 0.44]]);
    collar(&mut l, 0.086, 0.47);
    l.extend([[0.05, 0.5], [0.068, 0.53], [0.073, 0.56], [0.066, 0.6], [0.046, 0.642], [0.016, 0.678]]);
    globe(&mut l, 0.022, 0.694, -0.8);
    lathe(&l, sides)
}
fn queen(sides: u32, beads: u32) -> Shape {
    let mut l = foot(0.155);
    l.extend([[0.066, 0.24], [0.048, 0.38], [0.043, 0.52]]);
    collar(&mut l, 0.094, 0.56);
    l.extend([[0.05, 0.59], [0.058, 0.64], [0.075, 0.7], [0.098, 0.755], [0.09, 0.76], [0.076, 0.742]]);
    l.extend([[0.06, 0.765], [0.034, 0.785]]);
    globe(&mut l, 0.026, 0.806, -0.8);
    let mut all = lathe(&l, sides);
    round(&mut all, beads, 0.09, 0.766, &ball(0.0135, 14));
    all
}
fn king(sides: u32) -> Shape {
    let mut l = foot(0.16);
    l.extend([[0.068, 0.24], [0.052, 0.4], [0.047, 0.56]]);
    collar(&mut l, 0.098, 0.6);
    l.extend([[0.054, 0.63], [0.062, 0.69], [0.082, 0.765], [0.084, 0.778], [0.07, 0.8], [0.03, 0.818], [0.0, 0.822]]);
    let mut all = lathe(&l, sides);
    all.add(block([0.028, 0.125, 0.026], 0.005).at([0.0, 0.872, 0.0]));
    all.add(block([0.086, 0.028, 0.026], 0.005).at([0.0, 0.885, 0.0]));
    all
}
fn knight(sides: u32, carved: bool) -> Shape {
    let mut l = foot(0.145);
    l.extend([[0.092, 0.168], [0.096, 0.182], [0.09, 0.196], [0.0, 0.2]]);
    let mut all = lathe(&l, sides);
    if !carved {
        // A blade that leans forward: the least that is still a horse.
        let rings = [
            [0.19, 0.03, 0.0, 0.07, 0.045],
            [0.3, 0.05, 0.05, 0.072, 0.04],
            [0.42, 0.05, 0.35, 0.074, 0.036],
            [0.53, 0.012, 0.85, 0.074, 0.033],
            [0.59, -0.055, 1.35, 0.066, 0.03],
            [0.6, -0.13, 1.6, 0.052, 0.027],
        ];
        all.add(drawn(&rings, 32, 0.0));
        return all;
    }
    let rings = [
        [0.188, 0.012, 0.0, 0.088, 0.066],
        [0.25, 0.024, -0.05, 0.085, 0.057],
        [0.32, 0.034, 0.02, 0.081, 0.05],
        [0.4, 0.036, 0.2, 0.08, 0.047],
        [0.47, 0.026, 0.55, 0.078, 0.046],
        [0.527, -0.004, 1.05, 0.074, 0.047],
        [0.547, -0.045, 1.6, 0.068, 0.047],
        [0.527, -0.09, 2.0, 0.056, 0.042],
        [0.494, -0.13, 2.2, 0.044, 0.035],
        [0.466, -0.16, 2.25, 0.04, 0.034],
        [0.45, -0.177, 2.3, 0.028, 0.024],
    ];
    all.add(drawn(&rings, 36, 0.5));
    for side in [-1.0, 1.0] {
        let ear = lathe(&[[0.0, 0.0], [0.019, 0.01], [0.021, 0.028], [0.013, 0.056], [0.0, 0.082]], 16);
        all.add(ear.at([side * 0.028, 0.572, 0.006]));
        all.add(ball(0.0095, 14).at([side * 0.041, 0.548, -0.062]));
    }
    all
}

pub fn all(i: &Input) -> [Shape; 6] {
    let sides = (i.param("sides") as u32).clamp(6, 128);
    let (wide, high) = (i.param("girth").clamp(0.3, 2.0), i.param("height").clamp(0.3, 3.0));
    let beads = (i.param("crown") as u32).min(24);
    [pawn(sides), knight(sides, i.param("knight") > 0.5), bishop(sides), rook(sides), queen(sides, beads), king(sides)]
        .map(|s| s.stretch(wide, high))
}
