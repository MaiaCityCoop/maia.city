//! Turned pieces that fall: rigid bodies among pieces that stand still and one that a hand moves.
//! A piece that only stands is asleep, until something touches it.
//! Each step follows from the one before and nothing else, so every moment of a film is the same each time.
use crate::board::KING;
use crate::hand::profile;
use std::cell::RefCell;

pub type V = [f32; 3];
pub type Q = [f32; 4];
pub fn add(a: V, b: V) -> V {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
pub fn sub(a: V, b: V) -> V {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
pub fn times(a: V, k: f32) -> V {
    a.map(|x| x * k)
}
pub fn dot(a: V, b: V) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
pub fn cross(a: V, b: V) -> V {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
pub fn turned(q: Q, v: V) -> V {
    let u = [q[0], q[1], q[2]];
    add(v, times(cross(u, add(cross(u, v), times(v, q[3]))), 2.0))
}
/** First b, then a. */
pub fn after(a: Q, b: Q) -> Q {
    let (u, v) = ([a[0], a[1], a[2]], [b[0], b[1], b[2]]);
    let w = add(add(times(v, a[3]), times(u, b[3])), cross(u, v));
    [w[0], w[1], w[2], a[3] * b[3] - dot(u, v)]
}
pub fn about(axis: V, angle: f32) -> Q {
    let (s, c) = (angle / 2.0).sin_cos();
    [axis[0] * s, axis[1] * s, axis[2] * s, c]
}
pub fn unit(q: Q) -> Q {
    let l = q.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-9);
    q.map(|x| x / l)
}

/** Where a piece is: the middle of its foot, and how it is turned. */
#[derive(Clone, Copy)]
pub struct Pose {
    pub at: V,
    pub turn: Q,
}
/** A piece that is in the way: it stands upright at `at` and moves with `speed`. */
pub struct Other {
    pub what: u8,
    pub at: V,
    pub speed: V,
}

/** The board's edge from its middle, and how far below it the ground is. */
const EDGE: f32 = 2.225;
pub const GROUND: f32 = -0.13;
const PULL: f32 = 11.0;
pub const STEP: f32 = 1.0 / 240.0;
const ROUNDS: usize = 6;
const RUB: f32 = 0.3;
const STAYS: f32 = 14.0;

/** What touches: where, which way out, how deep, how fast the other goes; what has pushed so far. */
struct Touch {
    /** Which body, and the other one, with where it is touched. */
    who: usize,
    by: Option<(usize, V)>,
    arm: V,
    out: V,
    deep: f32,
    speed: V,
    back: f32,
    pushed: f32,
    rubbed: V,
}
#[derive(Clone)]
pub struct Body {
    rings: &'static [[f32; 2]],
    mid: f32,
    at: V,
    turn: Q,
    speed: V,
    spin: V,
    /** One over how hard it is to spin, across its axis and about it. */
    ease: [f32; 2],
    /** One over its weight; a king's is 1. */
    light: f32,
    asleep: bool,
    /** What it loses of its spin in a second while it lies and rolls. */
    stays: f32,
}

impl Body {
    pub fn new(what: u8, pose: Pose) -> Body {
        let rings = profile(what);
        let high = rings[rings.len() - 1][0];
        let wide = rings.iter().map(|r| r[1]).sum::<f32>() / rings.len() as f32;
        let mid = high * 0.36;
        Body {
            rings,
            mid,
            at: add(pose.at, turned(pose.turn, [0.0, mid, 0.0])),
            turn: pose.turn,
            speed: [0.0; 3],
            spin: [0.0; 3],
            ease: [12.0 / (3.0 * wide * wide + high * high), 2.0 / (wide * wide)],
            light: 1.0,
            asleep: false,
            stays: 0.0,
        }
    }
    /** The one that falls over them. */
    pub fn falling(what: u8, pose: Pose) -> Body {
        Body { stays: STAYS, ..Body::new(what, pose) }
    }
    /** One that stands until it is touched, as heavy as its wood. */
    pub fn standing(what: u8, pose: Pose) -> Body {
        let wood = |what| profile(what).windows(2).map(|w| (w[1][0] - w[0][0]) * (w[0][1] + w[1][1]).powi(2)).sum::<f32>();
        Body { light: wood(KING) / wood(what), asleep: true, stays: STAYS, ..Body::new(what, pose) }
    }
    pub fn pose(&self) -> Pose {
        Pose { at: sub(self.at, turned(self.turn, [0.0, self.mid, 0.0])), turn: self.turn }
    }
    /** What a push of turning strength `t` does to its spin. */
    fn spun(&self, t: V) -> V {
        let axis = turned(self.turn, [0.0, 1.0, 0.0]);
        let along = times(axis, dot(axis, t));
        add(times(sub(t, along), self.ease[0]), times(along, self.ease[1]))
    }
    fn speed_at(&self, arm: V) -> V {
        add(self.speed, cross(self.spin, arm))
    }
    fn push(&mut self, arm: V, by: V) {
        let by = times(by, self.light);
        self.speed = add(self.speed, by);
        self.spin = add(self.spin, self.spun(cross(arm, by)));
    }
    /** How much speed one unit of push gives there. */
    fn gives(&self, arm: V, way: V) -> f32 {
        self.light * (1.0 + dot(cross(self.spun(cross(arm, way)), arm), way))
    }
    /** A finger at its head. */
    pub fn tip(&mut self, by: V) {
        let head = self.rings[self.rings.len() - 1][0] - self.mid;
        self.push(turned(self.turn, [0.0, head, 0.0]), by);
    }

    fn touch(&self, all: &mut Vec<Touch>, arm: V, out: V, deep: f32, speed: V) {
        if deep <= 0.0 {
            return;
        }
        let v = dot(sub(self.speed_at(arm), speed), out);
        let back = if v < -0.25 { -v * 0.22 } else { 0.0 };
        all.push(Touch { who: 0, by: None, arm, out, deep, speed, back, pushed: 0.0, rubbed: [0.0; 3] });
    }
    fn floor(&self, all: &mut Vec<Touch>, arm: V) {
        let p = add(self.at, arm);
        let on = p[0].abs().max(p[2].abs()) < EDGE;
        self.touch(all, arm, [0.0, 1.0, 0.0], if on { 0.0 } else { GROUND } - p[1], [0.0; 3]);
    }
    fn touches(&self, others: &[Other]) -> Vec<Touch> {
        let mut all = Vec::new();
        let axis = turned(self.turn, [0.0, 1.0, 0.0]);
        // The way down on a ring; none when it lies flat, then the foot has eight points.
        let down = sub(times(axis, axis[1]), [0.0, 1.0, 0.0]);
        let steep = dot(down, down).sqrt();
        if steep < 0.35 {
            let foot = self.rings[0][1];
            for k in 0..8 {
                let (s, c) = (k as f32 * std::f32::consts::FRAC_PI_4).sin_cos();
                self.floor(&mut all, turned(self.turn, [s * foot, -self.mid, c * foot]));
            }
        }
        for (i, [y, r]) in self.rings.iter().enumerate() {
            let middle = times(axis, y - self.mid);
            if steep >= 0.35 || (i > 0 && steep > 0.01) {
                self.floor(&mut all, add(middle, times(down, r / steep)));
            }
            for o in others {
                let c = add(self.at, middle);
                let away = [c[0] - o.at[0], 0.0, c[2] - o.at[2]];
                let far = dot(away, away).sqrt().max(1e-4);
                let wide = width(o.what, c[1] - o.at[1]);
                if wide > 0.0 {
                    let out = times(away, 1.0 / far);
                    self.touch(&mut all, sub(middle, times(out, *r)), out, wide + r - far, o.speed);
                }
            }
        }
        all
    }

    /** The nearest of this piece's skin to a ball: from this one's middle, which way out, how deep. */
    fn skin(&self, ball: V, r: f32) -> Option<(V, V, f32)> {
        let axis = turned(self.turn, [0.0, 1.0, 0.0]);
        let from = sub(ball, self.at);
        let high = self.rings[self.rings.len() - 1][0];
        let y = dot(from, axis) + self.mid;
        let on = times(axis, y.clamp(0.0, high) - self.mid);
        let wide = wide(self.rings, y.clamp(0.0, high - 1e-5));
        let side = sub(from, times(axis, y - self.mid));
        let far = dot(side, side).sqrt().max(1e-4);
        // Under its foot it is flat; its head is round.
        let (core, wide) = if y < 0.0 { (add(on, times(side, (wide / far).min(1.0))), 0.0) } else { (on, wide) };
        let away = sub(from, core);
        let far = dot(away, away).sqrt().max(1e-4);
        let out = times(away, 1.0 / far);
        let deep = wide + r - far;
        (deep > 0.0).then(|| (add(core, times(out, wide)), out, deep))
    }
    /** Where this piece, as balls along its axis, is in the other one. */
    fn meets(&self, other: &Body, me: usize, it: usize, all: &mut Vec<Touch>) {
        let apart = sub(self.at, other.at);
        let reach = |b: &Body| b.rings[b.rings.len() - 1][0] - b.mid + 0.05;
        if dot(apart, apart) > (reach(self) + reach(other)).powi(2) {
            return;
        }
        let axis = turned(self.turn, [0.0, 1.0, 0.0]);
        let high = self.rings[self.rings.len() - 1][0];
        for k in 0..=BALLS {
            let y = high * k as f32 / BALLS as f32;
            let (middle, r) = (times(axis, y - self.mid), wide(self.rings, y.min(high - 1e-5)));
            if let Some((there, out, deep)) = other.skin(add(self.at, middle), r) {
                let arm = sub(middle, times(out, r));
                let before = all.len();
                self.touch(all, arm, out, deep, other.speed_at(there));
                for t in &mut all[before..] {
                    (t.who, t.by, t.speed) = (me, Some((it, there)), [0.0; 3]);
                }
            }
        }
    }
    fn goes(&mut self, touched: bool) {
        // Felt under the foot and wood on wood: rolling ends too.
        let calm = if touched { 1.0 - 1.6 * STEP } else { 1.0 };
        self.spin = times(self.spin, calm);
        if touched && self.stays > 0.0 && turned(self.turn, [0.0, 1.0, 0.0])[1] < 0.3 {
            let fast = dot(self.spin, self.spin).sqrt().max(1e-6);
            self.spin = times(self.spin, (1.0 - self.stays * STEP / fast).max(0.0));
        }
        self.at = add(self.at, times(self.speed, STEP));
        let q = after([self.spin[0], self.spin[1], self.spin[2], 0.0], self.turn);
        self.turn = unit([0, 1, 2, 3].map(|i| self.turn[i] + q[i] * STEP / 2.0));
    }
}

/** So many balls less one a piece is for another one that falls against it. */
const BALLS: usize = 16;

fn found(all: &mut [Body], others: &[Other]) -> Vec<Touch> {
    let mut found = Vec::new();
    for (i, body) in all.iter().enumerate().filter(|b| !b.1.asleep) {
        let mut own = body.touches(others);
        own.iter_mut().for_each(|t| t.who = i);
        found.append(&mut own);
        for (k, other) in all.iter().enumerate() {
            if k > i || other.asleep {
                body.meets(other, i, k, &mut found);
            }
        }
    }
    for t in &found {
        if let Some((k, _)) = t.by {
            all[k].asleep = false;
        }
    }
    found
}
impl Touch {
    /** How fast the one goes against the other there. */
    fn slides(&self, all: &[Body]) -> V {
        let its = self.by.map_or(self.speed, |(k, arm)| all[k].speed_at(arm));
        sub(all[self.who].speed_at(self.arm), its)
    }
    fn gives(&self, all: &[Body], way: V) -> f32 {
        all[self.who].gives(self.arm, way) + self.by.map_or(0.0, |(k, arm)| all[k].gives(arm, way))
    }
    fn push(&self, all: &mut [Body], by: V) {
        all[self.who].push(self.arm, by);
        if let Some((k, arm)) = self.by {
            all[k].push(arm, times(by, -1.0));
        }
    }
    fn solve(&mut self, all: &mut [Body]) {
        let v = self.slides(all);
        let out = ((self.deep - 0.001).max(0.0) * 0.15 / STEP).min(1.2).max(self.back);
        let more = ((out - dot(v, self.out)) / self.gives(all, self.out)).max(-self.pushed);
        self.pushed += more;
        self.push(all, times(self.out, more));
        let v = self.slides(all);
        let slip = sub(v, times(self.out, dot(v, self.out)));
        let fast = dot(slip, slip).sqrt();
        if fast > 1e-5 {
            let way = times(slip, 1.0 / fast);
            let want = sub(self.rubbed, times(way, fast / self.gives(all, way)));
            let most = RUB * self.pushed;
            let is = dot(want, want).sqrt();
            let next = if is > most { times(want, most / is) } else { want };
            self.push(all, sub(next, self.rubbed));
            self.rubbed = next;
        }
    }
}

/** One step of all bodies at once, among others that nothing moves. */
pub fn step(all: &mut [Body], others: &[Other]) {
    for body in all.iter_mut().filter(|b| !b.asleep) {
        body.speed[1] -= PULL * STEP;
    }
    let mut touches = found(all, others);
    for _ in 0..ROUNDS {
        touches.iter_mut().for_each(|t| t.solve(all));
    }
    for (i, body) in all.iter_mut().enumerate().filter(|b| !b.1.asleep) {
        body.goes(touches.iter().any(|t| t.who == i || t.by.is_some_and(|b| b.0 == i)));
    }
}

/** A fall as far as it was worked out: what decides it, the bodies, and after how many steps. */
struct Fall {
    of: Vec<u32>,
    all: Vec<Body>,
    steps: usize,
}
/** So many falls at once are on the way at most, with room for a second game. */
const FALLS: usize = 4;
thread_local!(static KEPT: RefCell<Vec<Fall>> = const { RefCell::new(Vec::new()) });

/** Where bodies are after so many steps. `of` is all that decides their fall. The next picture goes on
 * from the last one's: the steps are the same ones, so the answer is too, but for a tenth of the time. */
pub fn fall(of: &[f32], begins: Vec<Body>, steps: usize, mut step: impl FnMut(&mut [Body], usize)) -> Vec<Pose> {
    let of: Vec<u32> = of.iter().map(|x| x.to_bits()).collect();
    KEPT.with_borrow_mut(|kept| {
        let known = kept.iter().position(|f| f.of == of).map(|i| kept.remove(i));
        let mut now = known.filter(|f| f.steps <= steps).unwrap_or(Fall { of, all: begins, steps: 0 });
        while now.steps < steps {
            step(&mut now.all, now.steps);
            now.steps += 1;
        }
        let poses = now.all.iter().map(Body::pose).collect();
        kept.truncate(FALLS - 1);
        kept.insert(0, now);
        poses
    })
}

/** How wide a piece is at a height, 0 above and below it. */
fn width(what: u8, y: f32) -> f32 {
    if y < 0.0 {
        return 0.0;
    }
    wide(profile(what), y)
}
fn wide(rings: &[[f32; 2]], y: f32) -> f32 {
    rings.windows(2).find(|w| y <= w[1][0]).map_or(0.0, |w| {
        w[0][1] + (w[1][1] - w[0][1]) * (y - w[0][0]) / (w[1][0] - w[0][0])
    })
}
