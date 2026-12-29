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

use board::{KING, PAWN};
use body::{add, dot, sub, turned, Pose, V};
use hand::{beaten, profile};

fn at(x: f32, z: f32) -> Pose {
    Pose {
        at: [x, 0.0, z],
        turn: [0.0, 0.0, 0.0, 1.0],
    }
}
fn far(a: V, b: V) -> f32 {
    dot(sub(a, b), sub(a, b)).sqrt()
}
/** A piece as balls along its axis, a tenth of a ring apart. */
fn balls(what: u8, pose: Pose) -> Vec<(V, f32)> {
    let ball = |w: &[[f32; 2]], k: usize| {
        let [y, r] = [0, 1].map(|i| w[0][i] + (w[1][i] - w[0][i]) * k as f32 / 10.0);
        (add(pose.at, turned(pose.turn, [0.0, y, 0.0])), r)
    };
    let mut all = Vec::new();
    for w in profile(what).windows(2) {
        all.extend((0..=10).map(|k| ball(w, k)));
    }
    all
}
fn overlap(a: &[(V, f32)], b: &[(V, f32)]) -> f32 {
    let mut deepest = 0f32;
    for p in a {
        for q in b {
            deepest = deepest.max(p.1 + q.1 - far(p.0, q.0));
        }
    }
    deepest
}

#[test]
fn a_falling_king_hits_the_pawn_before_him_and_it_gives_way() {
    let around = [(PAWN, at(0.01, 0.5)), (PAWN, at(1.5, 0.5))];
    let play = |seconds| beaten(at(0.0, 0.0), [0.0, 0.0, 1.0], &around, seconds);
    let mut deepest = 0f32;
    let mut all = Vec::new();
    for n in 0..=300 {
        all.push(play(n as f32 / 60.0));
        deepest = deepest.max(overlap(&balls(KING, all[n][0]), &balls(PAWN, all[n][1])));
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
