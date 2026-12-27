// How everything looks: the slabs, the turned pieces with their scuffed feet, the horse's head, the
// chest and the bench. Metres; each piece stands on its zero.
use crate::board::{BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK};
use crate::ground::{RIM, SQUARE, TOP};
use crate::pen::{kind, stuff, Part, Pen};

/** Who is there: looks, then the colours of shirt, trousers and shoes. The old man first. */
pub const PEOPLE: [(i32, [i32; 3]); 3] =
    [(1340, [0x7c8a78, 0x5a5143, 0x3a2f28]), (122, [-1, -1, -1]), (38, [0x8a5a44, 0x3c4350, -1])];

/** Numbers of the shapes: black and white pieces by kind, then the rest. */
pub const BOARD: usize = 20;
pub const TRUNK: usize = 21;
pub const SEAT: usize = 22;
pub const MARK: usize = 23;
pub const RING: usize = 24;
pub const FRAME: usize = 25;
/** Base and head of a knight are two shapes: a horse is not turned on a lathe. */
pub const HORSE: usize = 7;
pub fn shape_of(what: u8, black: bool) -> usize {
    what as usize + if black { 8 } else { 0 }
}

/** Metres from the foot of a piece to its top. */
pub fn tall(what: u8) -> f64 {
    match what {
        PAWN => 0.52,
        ROOK => 0.58,
        KNIGHT => 0.66,
        BISHOP => 0.71,
        QUEEN => 0.82,
        _ => 0.92,
    }
}
/** Metres round the middle of a piece that belong to it. */
pub fn wide(what: u8) -> f64 {
    if what == PAWN {
        // Below 0.12 it is turned with 18 sides instead of 28, and there are sixteen of them.
        0.119
    } else {
        0.14
    }
}
pub fn name(what: u8) -> &'static str {
    ["", "pawn", "knight", "bishop", "rook", "queen", "king"][what as usize]
}

/** Ivory gone yellow and black gone grey; where they are pushed about the coat has worn off. */
const COAT: [[i32; 2]; 2] = [[0xd8ccb0, 0xa3957a], [0x4a443d, 0x7a6f61]];

fn turned(ink: i32, line: &[(f64, f64)]) -> Part {
    let list = line.iter().flat_map(|&(r, y)| [r, y]).collect();
    // Its widest place says how many sides it gets: 18 below 0.12 m, 28 above.
    Part { list, ..Part::new(kind::LATHE, stuff::PAINT, ink, [0.23, 1.0, 0.23], [0.0; 3]) }
}

/** The foot that all pieces share, up to where each goes its own way. */
fn foot(r: f64) -> Vec<(f64, f64)> {
    let at = |a: f64, y: f64| (r * a, y);
    vec![at(1.0, 0.035), at(1.0, 0.066), at(0.87, 0.08), at(0.88, 0.098), at(0.66, 0.145)]
}
/** A ring round the neck, `r` wide at `y`. */
fn collar(line: &mut Vec<(f64, f64)>, r: f64, y: f64) {
    line.extend([(r * 0.72, y - 0.02), (r, y - 0.004), (r * 0.94, y + 0.012)]);
}
fn globe(line: &mut Vec<(f64, f64)>, r: f64, y: f64, from: f64, rings: usize) {
    for i in 0..=rings {
        let a = from + (std::f64::consts::FRAC_PI_2 - from) * i as f64 / rings as f64;
        line.push(((r * a.cos()).max(0.0), y + r * a.sin()));
    }
}

fn profile(what: u8) -> Vec<(f64, f64)> {
    let r = wide(what);
    let mut l = foot(r);
    match what {
        PAWN => {
            // There are sixteen of them, and nobody counts the steps of so small a foot.
            l.drain(2..4);
            l.extend([(0.05, 0.22), (0.038, 0.33)]);
            collar(&mut l, 0.075, 0.375);
            globe(&mut l, 0.068, 0.452, -0.95, 4);
        }
        ROOK => {
            l.extend([(0.074, 0.22), (0.066, 0.32), (0.066, 0.4)]);
            collar(&mut l, 0.098, 0.43);
            l.extend([(0.078, 0.452), (0.096, 0.475), (0.1, 0.5), (0.1, 0.535), (0.07, 0.535)]);
            l.extend([(0.066, 0.5), (0.0, 0.495)]);
        }
        BISHOP => {
            l.extend([(0.056, 0.24), (0.044, 0.36), (0.04, 0.44)]);
            collar(&mut l, 0.085, 0.47);
            l.extend([(0.05, 0.492), (0.066, 0.52), (0.071, 0.55), (0.066, 0.585), (0.05, 0.622)]);
            l.extend([(0.03, 0.65), (0.014, 0.666)]);
            globe(&mut l, 0.022, 0.688, -0.9, 2);
        }
        QUEEN => {
            l.extend([(0.064, 0.24), (0.046, 0.38), (0.042, 0.52)]);
            collar(&mut l, 0.092, 0.56);
            l.extend([(0.052, 0.585), (0.06, 0.64), (0.078, 0.7), (0.094, 0.74), (0.086, 0.742)]);
            l.extend([(0.07, 0.725), (0.056, 0.752), (0.034, 0.772)]);
            globe(&mut l, 0.026, 0.794, -0.9, 2);
        }
        KING => {
            l.extend([(0.066, 0.24), (0.05, 0.4), (0.046, 0.56)]);
            collar(&mut l, 0.096, 0.6);
            l.extend([(0.054, 0.625), (0.062, 0.68), (0.082, 0.755), (0.084, 0.768), (0.07, 0.79)]);
            l.extend([(0.03, 0.806), (0.0, 0.81)]);
        }
        _ => l.extend([(0.088, 0.175), (0.092, 0.19), (0.07, 0.2), (0.0, 0.2)]),
    }
    l
}

fn figure(what: u8, black: bool) -> Vec<Part> {
    let [coat, worn] = COAT[usize::from(black)];
    let r = wide(what);
    let mut all = vec![
        turned(worn, &[(0.0, 0.0), (r * 0.96, 0.0), (r, 0.035)]),
        turned(coat, &profile(what)),
    ];
    let block = |size, at| Part::new(kind::BOX, stuff::PAINT, coat, size, at).round(0.006);
    if what == ROOK {
        for i in 0..6 {
            let a = i as f64 * std::f64::consts::PI / 3.0;
            let at = [a.sin() * 0.083, 0.553, -a.cos() * 0.083];
            all.push(block([0.056, 0.05, 0.032], at).turn(a, 0.0, 0.0));
        }
    } else if what == KING {
        all.push(block([0.026, 0.115, 0.024], [0.0, 0.862, 0.0]));
        all.push(block([0.082, 0.026, 0.024], [0.0, 0.872, 0.0]));
    } else if what == QUEEN {
        for i in 0..9 {
            let a = i as f64 * std::f64::consts::TAU / 9.0;
            let at = [a.sin() * 0.084, 0.744, -a.cos() * 0.084];
            let bead = Part::new(kind::BOX, stuff::PAINT, coat, [0.024, 0.026, 0.016], at);
            all.push(bead.turn(a, 0.0, 0.0));
        }
    } else if what == BISHOP {
        // The cut in the hat, as a dark line.
        let cut = Part::new(kind::BOX, stuff::PAINT, worn, [0.012, 0.062, 0.1], [0.02, 0.6, 0.0]);
        all.push(cut.turn(0.0, 0.0, 0.5));
    }
    all
}

/** Neck, head and nose of a horse: rings round a bent line, each `h` long and `t` thick. It looks
 * to the back of the board; a black one is turned round when it is put there. */
fn horse(pen: &mut Pen, black: bool) {
    let rings: [[f64; 5]; 11] = [
        // y, z, how the line leans forward, half length, half thickness
        [0.19, 0.012, 0.0, 0.088, 0.066],
        [0.25, 0.022, -0.05, 0.084, 0.056],
        [0.32, 0.032, 0.02, 0.08, 0.049],
        [0.40, 0.034, 0.2, 0.078, 0.046],
        [0.47, 0.024, 0.55, 0.076, 0.045],
        [0.525, -0.004, 1.05, 0.072, 0.046],
        [0.545, -0.045, 1.6, 0.066, 0.046],
        [0.525, -0.088, 2.0, 0.054, 0.041],
        [0.493, -0.128, 2.2, 0.043, 0.034],
        [0.466, -0.158, 2.25, 0.039, 0.033],
        [0.452, -0.174, 2.3, 0.026, 0.022],
    ];
    const N: usize = 14;
    let (mut at, mut of) = (Vec::new(), Vec::<[u16; 3]>::new());
    for [y, z, lean, h, t] in rings {
        // Across the line the ring runs from the mane to the throat.
        let (c, s) = (lean.cos(), lean.sin());
        for k in 0..N {
            let a = k as f64 * std::f64::consts::TAU / N as f64;
            let along = a.cos() * h;
            // The mane is a ridge, the throat is round.
            let thin = if a.cos() > 0.0 { 1.0 - 0.45 * a.cos().powi(3) } else { 1.0 };
            at.push([a.sin() * t * thin, y + along * s, z + along * c]);
        }
    }
    let id = |ring: usize, k: usize| (ring * N + k % N) as u16;
    for ring in 0..rings.len() - 1 {
        for k in 0..N {
            of.push([id(ring, k), id(ring, k + 1), id(ring + 1, k + 1)]);
            of.push([id(ring, k), id(ring + 1, k + 1), id(ring + 1, k)]);
        }
    }
    let last = rings.len() - 1;
    for k in 1..N - 1 {
        of.push([id(last, 0), id(last, k), id(last, k + 1)]);
    }
    // Two ears.
    for side in [-1.0, 1.0] {
        let first = at.len() as u16;
        let x = side * 0.026;
        at.extend([[x - 0.02, 0.575, 0.026], [x + 0.02, 0.575, 0.026], [x, 0.565, -0.024]]);
        at.push([x + side * 0.004, 0.632, 0.0]);
        of.extend([[0, 1, 3], [1, 2, 3], [2, 0, 3]].map(|t| t.map(|i| first + i)));
    }
    pen.mesh(shape_of(HORSE as u8, black), stuff::PAINT, COAT[usize::from(black)][0], &at, &of);
}

fn slabs() -> Vec<Part> {
    let deep = 0.09;
    let tone = |i: i32| [0xb9b2a2, 0xc2bbab, 0xb0aa9c, 0xbdb4a1][(i.unsigned_abs() % 4) as usize];
    let dusk = |i: i32| [0x56534f, 0x4c4a48, 0x5e5a54, 0x504d4c][(i.unsigned_abs() % 4) as usize];
    let mut all = Vec::new();
    for i in 0..64 {
        let (x, z) = (i % 8, i / 8);
        let dark = (x + z) % 2 == 1;
        let ink = if dark { dusk(i * 7 + z * 3) } else { tone(i * 5 + z) };
        let at = [(x as f64 - 3.5) * SQUARE, TOP - deep / 2.0, (z as f64 - 3.5) * SQUARE];
        let size = [SQUARE - 0.009, deep, SQUARE - 0.009];
        // A broken edge shows on the light ones only.
        let slab = Part::new(kind::BOX, stuff::SLABS, ink, size, at);
        all.push(if dark { slab } else { slab.round(0.006) });
    }
    all
}

/** Kerbs of granite round the slabs, and the bed they lie in, down into the bank. */
fn frame() -> Vec<Part> {
    let half = SQUARE * 4.0;
    let bed = [half * 2.0, 0.4, half * 2.0];
    let mut all =
        vec![Part::new(kind::BOX, stuff::GRANITE, 0x3a3733, bed, [0.0, TOP - 0.012 - 0.2, 0.0])];
    let (mid, long) = ((half + RIM) / 2.0, RIM * 2.0);
    for side in [-1.0, 1.0] {
        let kerb = |size, at| Part::new(kind::BOX, stuff::GRANITE, 0xa8a49a, size, at).round(0.008);
        let y = TOP - 0.002 - 0.2;
        all.push(kerb([long, 0.4, RIM - half - 0.006], [0.0, y, side * mid]));
        all.push(kerb([RIM - half - 0.006, 0.4, half * 2.0 - 0.008], [side * mid, y, 0.0]));
    }
    all
}

/** The chest the pieces sleep in: boards, iron bands, a lid that hangs over. */
fn chest() -> Vec<Part> {
    let board = |size, at| Part::new(kind::BOX, stuff::OAK, 0x8a6a48, size, at).round(0.006);
    let iron = |size, at| Part::new(kind::BOX, stuff::STEEL, 0x4b4a48, size, at);
    let mut all = Vec::new();
    for i in 0..4 {
        all.push(board([1.3, 0.128, 0.6], [0.0, 0.11 + i as f64 * 0.132, 0.0]));
    }
    for side in [-1.0, 1.0] {
        all.push(board([0.09, 0.05, 0.62], [side * 0.5, 0.025, 0.0]));
        all.push(iron([0.05, 0.55, 0.612], [side * 0.45, 0.32, 0.0]));
    }
    all.push(board([1.38, 0.045, 0.68], [0.0, 0.596, 0.0]));
    all.push(iron([0.09, 0.11, 0.02], [0.0, 0.53, 0.31]));
    all
}

/** A bench as they stand on the bank: three boards to sit on, two for the back, feet of stone. */
fn bench() -> Vec<Part> {
    let board = |size, at| Part::new(kind::BOX, stuff::OAK, 0x9a7b58, size, at).round(0.008);
    let mut all = Vec::new();
    for i in 0..3 {
        all.push(board([1.9, 0.04, 0.13], [0.0, 0.45, 0.14 - i as f64 * 0.145]));
    }
    for i in 0..2 {
        all.push(
            board([1.9, 0.13, 0.035], [0.0, 0.62 + i as f64 * 0.165, -0.26 - i as f64 * 0.03])
                .turn(0.0, -0.18, 0.0),
        );
    }
    for side in [-1.0, 1.0] {
        let x = side * 0.68;
        let leg = |size, at| Part::new(kind::BOX, stuff::GRANITE, 0x9d9a94, size, at).round(0.01);
        all.push(leg([0.11, 0.63, 0.4], [x, 0.115, 0.0]));
        let arm = Part::new(kind::BOX, stuff::STEEL, 0x3d3f3f, [0.05, 0.5, 0.012], [x, 0.66, -0.3]);
        all.push(arm.turn(0.0, -0.18, 0.0));
    }
    all
}

pub fn make(pen: &mut Pen) {
    for black in [false, true] {
        for what in [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] {
            pen.shape(shape_of(what, black), &figure(what, black));
        }
        horse(pen, black);
    }
    pen.shape(BOARD, &slabs());
    pen.shape(FRAME, &frame());
    pen.shape(TRUNK, &chest());
    pen.shape(SEAT, &bench());
    let chalk = |k, size| Part::new(k, stuff::CHALK, 0xf2efe4, size, [0.0; 3]);
    pen.shape(MARK, &[chalk(kind::CYLINDER, [0.13, 0.006, 0.13])]);
    pen.shape(RING, &[chalk(kind::RING, [0.4, 0.014, 0.4])]);
}
