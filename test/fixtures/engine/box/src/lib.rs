//! One box that stands on the ground: the smallest thing there is to grow.
mod abi;
mod side;

use abi::{Input, Part};

fn grow(i: &Input) -> Vec<Part> {
    let mut all = Part::default();
    for axis in 0..3 {
        for out in [-1.0, 1.0] {
            side::add(&mut all, axis, out, i.param("size"));
        }
    }
    vec![all]
}
program!(grow);
