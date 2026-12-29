//! How the starter's chess pieces fall: the program's own files, without what makes them a program.
#[allow(dead_code)]
#[rustfmt::skip]
#[path = "../../starter/chess-game/src/board.rs"]
mod board;
#[allow(dead_code)]
#[rustfmt::skip]
#[path = "../../starter/chess-game/src/body.rs"]
mod body;
#[allow(dead_code)]
#[rustfmt::skip]
#[path = "../../starter/chess-game/src/hand.rs"]
mod hand;

use board::{BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK};
use body::{add, dot, sub, turned, Pose, V};
use hand::{beaten, height, profile, struck, Way};
use std::f32::consts::TAU;

fn at(x: f32, z: f32) -> Pose {
    Pose {
        at: [x, 0.0, z],
        turn: [0.0, 0.0, 0.0, 1.0],
    }
}
fn far(a: V, b: V) -> f32 {
    dot(sub(a, b), sub(a, b)).sqrt()
}
/** How wide a piece is at a height. */
fn wide(what: u8, y: f32) -> f32 {
    let rings = profile(what);
    let w = rings
        .windows(2)
        .find(|w| y <= w[1][0])
        .unwrap_or(&rings[rings.len() - 2..]);
    w[0][1] + (w[1][1] - w[0][1]) * (y - w[0][0]) / (w[1][0] - w[0][0])
}
/** How deep the skin of `a` is in `b` at most. */
fn within(a: (u8, Pose), b: (u8, Pose)) -> f32 {
    let (q, high) = (b.1.turn, height(b.0));
    let mut deepest = 0f32;
    for n in 0..24 * 16 {
        let y = height(a.0) * (n / 16) as f32 / 23.0;
        let (s, c) = ((n % 16) as f32 * TAU / 16.0).sin_cos();
        let r = wide(a.0, y);
        let p = add(a.1.at, turned(a.1.turn, [s * r, y, c * r]));
        let p = turned([-q[0], -q[1], -q[2], q[3]], sub(p, b.1.at));
        if p[1] > 0.0 && p[1] < high {
            deepest = deepest.max((wide(b.0, p[1]) - p[0].hypot(p[2])).min(p[1]).min(high - p[1]));
        }
    }
    deepest
}
fn overlap(a: (u8, Pose), b: (u8, Pose)) -> f32 {
    within(a, b).max(within(b, a))
}

#[test]
fn a_struck_piece_is_never_in_the_one_that_strikes_it_or_in_those_around() {
    let still = [(ROOK, at(0.5, 0.5)), (KNIGHT, at(-0.5, 0.5))];
    for (what, by) in [(PAWN, BISHOP), (ROOK, QUEEN), (QUEEN, KNIGHT)] {
        let mut way = Way::new(by, at(0.0, -1.5), at(0.0, 0.0), 1.6, 0.35);
        way.high = height(what) * 0.62;
        for n in 0..96 {
            let seconds = n as f32 / 60.0;
            let lies = (what, struck(what, at(0.0, 0.0), &way, &still, seconds));
            for other in still.into_iter().chain([(by, way.at(seconds))]) {
                let deep = overlap(lies, other);
                assert!(deep < 0.03, "{what} is {deep} in {} at {seconds}", other.0);
            }
        }
        let end = struck(what, at(0.0, 0.0), &way, &still, 1.6);
        assert!(far(end.at, [0.0; 3]) > 0.2, "{what} stayed");
    }
}

#[test]
fn a_falling_king_hits_the_pawn_before_him_and_it_gives_way() {
    let around = [(PAWN, at(0.01, 0.5)), (PAWN, at(1.5, 0.5))];
    let play = |seconds| beaten(at(0.0, 0.0), [0.0, 0.0, 1.0], &around, seconds);
    let mut deepest = 0f32;
    let mut all = Vec::new();
    for n in 0..=300 {
        all.push(play(n as f32 / 60.0));
        deepest = deepest.max(overlap((KING, all[n][0]), (PAWN, all[n][1])));
    }
    assert!(deepest < 0.03, "they are {deepest} in each other");
    let (end, before) = (&all[300], &all[288]);
    assert!(far(end[1].at, around[0].1.at) > 0.05, "the pawn stayed");
    assert_eq!(end[2].at, around[1].1.at, "nothing touched this one");
    assert!(turned(end[0].turn, [0.0, 1.0, 0.0])[1] < 0.6, "he did not fall");
    for (a, b) in end.iter().zip(before) {
        assert!(far(a.at, b.at) < 0.002, "still moving at the end");
    }
    // A film may jump: back, and into the middle.
    for n in [70, 45, 140] {
        assert_eq!(play(n as f32 / 60.0)[1].at, all[n][1].at);
    }
}
