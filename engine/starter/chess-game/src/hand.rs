//! How a hand moves pieces: up, over and down again, slower the heavier and the farther, leaning into
//! it, and a last small rocking when the piece stands. What it takes it strikes with the piece it
//! holds; what happens then is body.rs'.
use crate::board::*;
use crate::body::*;
use std::f32::consts::{PI, TAU};

/** A piece's outline as it is turned: height and half its width, foot first. */
pub fn profile(what: u8) -> &'static [[f32; 2]] {
    match what {
        PAWN => &[[0.0, 0.125], [0.1, 0.1], [0.2, 0.055], [0.33, 0.06], [0.42, 0.078], [0.5, 0.03]],
        KNIGHT => &[[0.0, 0.145], [0.1, 0.12], [0.2, 0.09], [0.35, 0.08], [0.48, 0.08], [0.6, 0.05]],
        BISHOP => &[[0.0, 0.145], [0.1, 0.11], [0.24, 0.058], [0.46, 0.07], [0.56, 0.073], [0.7, 0.02]],
        ROOK => &[[0.0, 0.145], [0.1, 0.125], [0.22, 0.08], [0.4, 0.07], [0.5, 0.102], [0.58, 0.1]],
        QUEEN => &[[0.0, 0.155], [0.1, 0.12], [0.24, 0.066], [0.5, 0.06], [0.75, 0.1], [0.83, 0.03]],
        _ => &[[0.0, 0.16], [0.1, 0.125], [0.24, 0.068], [0.56, 0.065], [0.77, 0.084], [0.93, 0.03]],
    }
}
pub fn height(what: u8) -> f32 {
    profile(what).last().map_or(0.0, |r| r[0])
}
fn soft(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/** One piece on its way, in seconds from the move's begin. */
#[derive(Clone, Copy)]
pub struct Way {
    pub what: u8,
    pub from: Pose,
    pub to: Pose,
    pub starts: f32,
    pub takes: f32,
    /** How high it is carried, and how much more a leap has in its middle. */
    pub high: f32,
    pub leap: f32,
}
impl Way {
    /** `whole`: how long a move may take. */
    pub fn new(what: u8, from: Pose, to: Pose, whole: f32, lift: f32) -> Way {
        let d = sub(to.at, from.at);
        let far = dot(d, d).sqrt() / 0.5;
        let heavy = height(what);
        let takes = whole * (0.36 + 0.03 * far + 0.12 * heavy).min(0.72);
        Way { what, from, to, starts: whole * 0.05, takes, high: lift, leap: 0.0 }
    }

    pub fn at(&self, seconds: f32) -> Pose {
        let u = (seconds - self.starts) / self.takes;
        let t = u.clamp(0.0, 1.0);
        let way = sub(self.to.at, self.from.at);
        // The smoothest way from rest to rest, and how it speeds up.
        let s = t * t * t * (10.0 - 15.0 * t + 6.0 * t * t);
        let pull = t * (60.0 - 180.0 * t + 120.0 * t * t) / (self.takes * self.takes);
        let up = soft(t / 0.34) * (1.0 - soft((t - 0.66) / 0.34));
        let mut at = add(self.from.at, times(way, s));
        at[1] += self.high * up + self.leap * (PI * (s / 0.8).min(1.0)).sin();
        let mut turn = between(self.from.turn, self.to.turn, soft(t));

        let far = (way[0] * way[0] + way[2] * way[2]).sqrt();
        if far > 0.01 {
            let across = [way[2] / far, 0.0, -way[0] / far];
            let since = (u - 1.0) * self.takes;
            let rock = if since > 0.0 { 0.045 * (-8.0 * since).exp() * (TAU * 4.5 * since).sin() } else { 0.0 };
            let lean = (pull * far * 0.03).clamp(-0.2, 0.2) * up + rock;
            turn = after(about(across, lean), turn);
            at[1] += profile(self.what)[0][1] * rock.abs().sin();
        }
        Pose { at, turn }
    }
    fn speed(&self, seconds: f32) -> V {
        times(sub(self.at(seconds + 0.004).at, self.at(seconds - 0.004).at), 125.0)
    }
}

fn between(a: Q, b: Q, t: f32) -> Q {
    let near: f32 = (0..4).map(|i| a[i] * b[i]).sum();
    let k = if near < 0.0 { -1.0 } else { 1.0 };
    unit([0, 1, 2, 3].map(|i| a[i] * (1.0 - t) + b[i] * k * t))
}

/** Where a struck piece is `seconds` after the move began: it stands until it is touched. */
pub fn struck(what: u8, stood: Pose, by: &Way, still: &[(u8, V)], seconds: f32) -> Pose {
    let reach = profile(what)[0][1] + profile(by.what)[0][1];
    let mut begins = by.starts;
    while begins < seconds {
        let d = sub(by.at(begins).at, stood.at);
        if d[0].hypot(d[2]) < reach {
            break;
        }
        begins += 1.0 / 60.0;
    }
    if begins >= seconds {
        return stood;
    }
    let near = near(still, stood.at);
    let mut of = told(what, stood, &near);
    of.extend(told(by.what, by.from, &[]));
    of.extend(told(by.what, by.to, &[]));
    of.extend([by.starts, by.takes, by.high, by.leap]);
    let steps = ((seconds - begins) / STEP).round() as usize;
    fall(&of, Body::new(what, stood), steps, |body, n| {
        let now = begins + n as f32 * STEP;
        let mut all = others(&near);
        all.push(Other { what: by.what, at: by.at(now).at, speed: by.speed(now) });
        body.step(&all);
    })
}

/** A beaten king, tipped over towards where there is most room; at rest after a while. */
pub fn beaten(stood: Pose, still: &[(u8, V)], seconds: f32) -> Pose {
    if seconds <= 0.0 {
        return stood;
    }
    let near = near(still, stood.at);
    let room = |k: usize| {
        let (s, c) = (k as f32 * TAU / 16.0).sin_cos();
        let head = |far: f32| add(stood.at, [s * far, 0.0, c * far]);
        let to = |p: V| near.iter().map(|o| sub(o.1, p)).map(|d| d[0].hypot(d[2])).fold(0.6, f32::min);
        ([s, 0.0, c], to(head(0.35)).min(to(head(0.6))).min(to(head(0.85))))
    };
    let first = room(0);
    let way = (1..16).map(room).fold(first, |a, b| if b.1 > a.1 + 0.001 { b } else { a }).0;
    let seconds = seconds.min(3.0);
    let push = (0.35 / STEP).round() as usize;
    let steps = (seconds / STEP).round() as usize;
    fall(&told(KING, stood, &near), Body::new(KING, stood), steps, |body, n| {
        if n < push {
            body.tip(times(way, 0.016));
        }
        body.step(&others(&near));
    })
}
/** A piece, how it stands and what stands near it, as numbers. */
fn told(what: u8, pose: Pose, near: &[(u8, V)]) -> Vec<f32> {
    let mut all = vec![f32::from(what)];
    all.extend(pose.at.iter().chain(&pose.turn));
    all.extend(near.iter().flat_map(|o| [f32::from(o.0), o.1[0], o.1[1], o.1[2]]));
    all
}

fn near(still: &[(u8, V)], at: V) -> Vec<(u8, V)> {
    let close = |o: &&(u8, V)| (o.1[0] - at[0]).hypot(o.1[2] - at[2]) < 1.6;
    still.iter().filter(close).copied().collect()
}
fn others(still: &[(u8, V)]) -> Vec<Other> {
    still.iter().map(|&(what, at)| Other { what, at, speed: [0.0; 3] }).collect()
}
