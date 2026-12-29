//! One thing that turns where it stands.
mod abi;

use abi::{Input, Placed};
use std::f32::consts::PI;

fn step(i: &Input) -> Vec<Placed> {
    let (s, c) = (i.seconds() / i.param("pace") * PI).sin_cos();
    let turn = [0.0, s, 0.0, c];
    vec![Placed { part: 0, material: 0, place: [0.0; 3], turn, size: 1.0, seed: 0.0 }]
}
program!(step);
