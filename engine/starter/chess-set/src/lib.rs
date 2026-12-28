//! A chess set: six turned and carved pieces, 64 squares and a frame. Metres; a square is half a
//! metre wide and its top lies at zero. The parts and materials are in the order of the contract.
mod abi;
mod pieces;
mod shape;

use abi::{Input, Part};
use shape::{block, Shape};

/** One square of the board, middle to middle. */
const SQUARE: f32 = 0.5;

fn squares(dark: bool, gap: f32) -> Shape {
    let mut all = Shape::default();
    for i in 0..64 {
        let (x, z) = (i % 8, i / 8);
        if ((x + z) % 2 == 1) == dark {
            let at = [(x as f32 - 3.5) * SQUARE, -0.04, (z as f32 - 3.5) * SQUARE];
            all.add(block([SQUARE - gap, 0.08, SQUARE - gap], 0.006).at(at));
        }
    }
    all
}

fn frame() -> Shape {
    let half = SQUARE * 4.0;
    let mut all = block([half * 2.0, 0.06, half * 2.0], 0.005).at([0.0, -0.09, 0.0]);
    for side in [-1.0, 1.0] {
        let off = side * (half + 0.115);
        all.add(block([half * 2.0 + 0.46, 0.15, 0.225], 0.018).at([0.0, -0.055, off]));
        all.add(block([0.225, 0.15, half * 2.0], 0.018).at([off, -0.055, 0.0]));
    }
    all
}

fn grow(i: &Input) -> Vec<Part> {
    let gap = i.param("gap") / 1000.0;
    let mut all: Vec<Part> = pieces::all(i).into_iter().map(|s| s.part(0)).collect();
    all.extend([squares(false, gap).part(1), squares(true, gap).part(2), frame().part(3)]);
    for (name, part) in all.iter_mut().enumerate() {
        part.name = name as u32;
    }
    all
}
program!(grow);
