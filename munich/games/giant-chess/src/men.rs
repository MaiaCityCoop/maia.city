// Whoever carries pieces: the old man, those who watch and lend a hand, and the player, whose feet
// and hands are led in the same way. Each has a list of errands and does one after the other.
use crate::ground::*;
use crate::look;
use crate::pen::{clip, Pen};
use crate::table::Table;
use std::collections::VecDeque;

/** Metres from the feet to what both hands reach: to the side, ahead, and their height. */
const REACH: (f64, f64, f64) = (0.12, 0.46, 0.5);
/** Seconds until the hands are there and until one stands again; engine clip `reach`. */
const TOUCH: f64 = 0.45;
const RISES: f64 = 1.1;
/** Metres a second, and how fast one turns. */
const PACE: f64 = 1.25;
const TURN: f64 = 5.0;
pub const YOU: i32 = -1;
/** How the right and the left hand lie, in the city's people and in the player's own picture. */
const BARS: [[f64; 3]; 2] = [[-0.25, -0.1, 1.0], [0.25, -0.1, 1.0]];
const OWN: [[f64; 3]; 2] = [[-0.5, -0.62, 0.6], [0.5, -0.62, 0.6]];
/** Where the door hangs the player's hands by itself. */
const HANG: [f64; 3] = [0.21, -0.27, -0.46];

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Act {
    Take(usize),
    /** Puts a piece down on a square, or among those that are taken. */
    Put(usize, P),
}
#[derive(Clone, PartialEq, Debug)]
pub enum Errand {
    /** To a point, and then to look that way. */
    Go(P, f64),
    /** To where something can be reached; which hand goes there, and what is done. */
    Reach(P, bool, Vec<Act>),
    Wait(f64),
    /** Out from between the pieces to where one has room, and then to look at that point. */
    Clear(P),
}
use Errand::*;

pub struct Man {
    pub id: i32,
    pub at: P,
    pub yaw: f64,
    pub list: VecDeque<Errand>,
    /** What the right and the left hand hold, and seconds since they took it. */
    pub hands: [Option<(usize, f64, [f64; 3])>; 2],
    way: Option<VecDeque<P>>,
    /** Seconds into the reach, and whether it has been done. */
    since: Option<f64>,
    done: bool,
    clip: usize,
    /** What he does when nothing is asked of him, and whom he looks at then. */
    pub rests: usize,
    pub faces: Option<f64>,
    /** The player's picture: eye over the feet, and how far they look up. */
    pub eye: (f64, f64),
    pub feet: Option<f64>,
    /** The way their view is led to, while their feet are. */
    led: Option<f64>,
    /** He does something once while he waits. */
    kept: bool,
    /** Seconds somebody has been standing where he wants to go. */
    pub waits: f64,
}

impl Man {
    pub fn new(id: i32, at: P, yaw: f64) -> Man {
        Man {
            id,
            at,
            yaw,
            list: VecDeque::new(),
            hands: [None; 2],
            way: None,
            since: None,
            done: false,
            clip: usize::MAX,
            rests: clip::STAND,
            faces: None,
            eye: (1.7, 0.0),
            feet: None,
            led: None,
            kept: false,
            waits: 0.0,
        }
    }
    pub fn idle(&self) -> bool {
        self.list.is_empty()
    }
    pub fn you(&self) -> bool {
        self.id == YOU
    }
    pub fn holds(&self, piece: usize) -> bool {
        self.hands.iter().flatten().any(|h| h.0 == piece)
    }

    fn acts(&mut self, pen: &mut Pen, what: usize) {
        if !self.you() && self.clip != what {
            pen.act(self.id, what, 1.0);
        }
        self.clip = what;
    }

    /** One step of his errands. */
    pub fn step(&mut self, t: &mut Table, others: &[(P, f64)], dt: f64) {
        match self.list.front().cloned() {
            None => {
                self.acts(&mut t.pen, self.rests);
                if let Some(to) = self.faces {
                    self.turn(to, dt * 0.6);
                }
            }
            Some(Wait(left)) => {
                if !self.kept {
                    self.acts(&mut t.pen, self.rests);
                }
                self.list[0] = Wait(left - dt);
                if left <= dt {
                    self.kept = false;
                    self.next();
                }
            }
            Some(Go(to, yaw)) => {
                if self.walks(t, others, dt, |p, _| (far(p, to) < 0.3).then(|| far(p, to)), |_| to)
                    && self.turn(yaw, dt)
                {
                    self.next();
                }
            }
            Some(Clear(at)) => {
                let good =
                    |p: P, room: f64| (room > 0.42).then(|| (1.1 - far(p, at)).max(0.0) * 4.0);
                if self.walks(t, others, dt, good, |p| p) && self.turn(towards(self.at, at), dt) {
                    self.next();
                }
            }
            Some(Reach(at, left, acts)) => self.reaches(t, others, dt, (at, left, acts)),
        }
        self.shows(t, dt);
    }

    /** Something done once, on the spot: a nod, a clap, a word with the hands. */
    pub fn plays(&mut self, t: &mut Table, what: usize) {
        t.pen.act(self.id, what, 1.0);
        self.clip = what;
        self.list.push_front(Wait(if what == clip::TALK { 2.6 } else { 1.6 }));
        self.kept = true;
    }
    /** Where he is about to step or to reach, when somebody stands there. */
    pub fn aims(&self) -> P {
        match (self.way.as_ref().and_then(|w| w.front()), self.list.front()) {
            (Some(&step), _) => step,
            (None, Some(Reach(at, ..))) => *at,
            _ => self.at,
        }
    }
    /** Forgets the way he was on. */
    pub fn stops(&mut self) {
        (self.way, self.since, self.done) = (None, None, false);
    }

    fn next(&mut self) {
        self.list.pop_front();
        self.way = None;
        self.since = None;
        self.done = false;
    }

    /** Goes the way it takes; true once he is there. `last` is the very point where he stops. */
    fn walks(
        &mut self,
        t: &mut Table,
        others: &[(P, f64)],
        dt: f64,
        good: impl Fn(P, f64) -> Option<f64>,
        last: impl Fn(P) -> P,
    ) -> bool {
        if self.way.is_none() {
            let mut stands = t.stands();
            stands.extend_from_slice(others);
            let mut way: VecDeque<P> = t.ways.find(self.at, &stands, good).into();
            let end = way.pop_back().unwrap_or(self.at);
            way.push_back(last(end));
            self.way = Some(way);
        }
        let way = self.way.as_mut().unwrap();
        let ahead = way.front().copied().unwrap_or(self.at);
        let near = |p: P, d: f64| others.iter().any(|&(q, _)| far(p, q) < d);
        if self.id != YOU && near(ahead, 0.36) && far(ahead, self.at) > 1e-3 {
            // Somebody is in the way: he waits a little, then he goes round them.
            self.waits += dt;
            if (self.waits * 30.0) as i32 % 24 == 23 {
                self.way = None;
            }
            self.acts(&mut t.pen, clip::STAND);
            return false;
        }
        if !way.is_empty() {
            self.waits = 0.0;
        }
        let mut left = PACE * dt * if self.id == YOU { 1.25 } else { 1.0 };
        let before = self.at;
        while let Some(&to) = way.front() {
            let d = far(self.at, to);
            if d > left {
                self.at.0 += (to.0 - self.at.0) / d * left;
                self.at.1 += (to.1 - self.at.1) / d * left;
                break;
            }
            self.at = to;
            left -= d;
            way.pop_front();
        }
        let there = way.is_empty();
        let ahead = way.get(1).or(way.front()).copied();
        if far(before, self.at) > 1e-4 {
            self.acts(&mut t.pen, clip::WALK);
            if let Some(to) = ahead {
                let yaw = towards(self.at, to);
                self.turn(yaw, dt * 1.6);
            }
        }
        there
    }

    /** Turns towards a way to look; true once he does. */
    fn turn(&mut self, to: f64, dt: f64) -> bool {
        if self.you() {
            // Their view goes along, but not so hard that they could not look elsewhere.
            let by = swing(self.yaw, to) * (3.0 * dt).min(1.0);
            self.led = Some(self.led.unwrap_or(self.yaw) + by);
            return true;
        }
        let by = swing(self.yaw, to);
        self.yaw = swing(0.0, self.yaw + by.clamp(-TURN * dt, TURN * dt));
        by.abs() <= TURN * dt
    }

    fn reaches(
        &mut self,
        t: &mut Table,
        others: &[(P, f64)],
        dt: f64,
        (at, left, acts): (P, bool, Vec<Act>),
    ) {
        if self.since.is_none() {
            let side = if left { -REACH.0 } else { REACH.0 };
            let (long, off) = (side.hypot(REACH.1), side.atan2(REACH.1));
            // Over the first row one can reach a little farther than another would bend.
            let most = if self.you() { 0.95 } else { 0.62 };
            let good = |p: P, room: f64| {
                let d = far(p, at);
                (d > 0.34 && d < most && room > 0.09)
                    .then(|| (d - long).abs() * 1.5 + (0.3 - room).max(0.0) * 6.0)
            };
            let you = self.you();
            let last = |p: P| {
                if you {
                    return p;
                }
                let way = towards(p, at);
                (at.0 - way.sin() * long, at.1 + way.cos() * long)
            };
            if !self.walks(t, others, dt, good, last) {
                return;
            }
            let way = towards(self.at, at);
            if !self.you() && !self.turn(way - off, dt) {
                self.acts(&mut t.pen, clip::STAND);
                return;
            }
            if !self.you() && others.iter().any(|&(q, _)| far(at, q) < 0.4) {
                self.waits += dt;
                self.acts(&mut t.pen, clip::STAND);
                return;
            }
            self.waits = 0.0;
            self.since = Some(0.0);
            self.clip = clip::REACH;
            if !self.you() {
                t.pen.act(self.id, clip::REACH, 1.0);
            }
        }
        let since = self.since.unwrap() + dt;
        self.since = Some(since);
        let way = towards(self.at, at);
        if self.you() {
            self.turn(way, dt);
        }
        if since >= TOUCH && !self.done {
            self.done = true;
            for act in acts {
                self.does(t, act);
            }
        }
        if since >= if self.you() { TOUCH + 0.1 } else { RISES } {
            self.clip = clip::STAND;
            self.next();
        }
    }

    fn does(&mut self, t: &mut Table, act: Act) {
        match act {
            Act::Take(piece) => {
                let hand = usize::from(self.hands[0].is_some());
                let p = t.pieces[piece].at;
                let from = self.seen([p.0, t.pieces[piece].y, p.1]);
                self.hands[hand] = Some((piece, 0.0, from));
                t.pieces[piece].held = true;
            }
            Act::Put(piece, to) => {
                self.drop(piece);
                t.put(piece, to);
                t.knock(piece, 1.0);
            }
        }
    }
    pub fn drop(&mut self, piece: usize) {
        for hand in &mut self.hands {
            if hand.is_some_and(|h| h.0 == piece) {
                *hand = None;
            }
        }
    }

    /** A point of the place as the body sees it: to its right, up from its feet, behind it. */
    fn seen(&self, p: [f64; 3]) -> [f64; 3] {
        let (dx, dz) = (p[0] - self.at.0, p[2] - self.at.1);
        let (s, c) = self.yaw.sin_cos();
        [dx * c + dz * s, p[1] - self.feet.unwrap_or(under(self.at)), -dx * s + dz * c]
    }

    /** Where a piece is that this hand holds, from the feet: its foot, in the body's own metres. */
    fn carried(&self, hand: usize, tall: f64) -> [f64; 3] {
        let side = if hand == 0 { 1.0 } else { -1.0 };
        if self.you() {
            return [side * 0.24, (self.eye.0 - 0.12 - tall).max(0.25), -0.62];
        }
        [side * 0.22, 0.33, -0.08]
    }

    /** Tells the city where he is and how he holds what he holds. */
    fn shows(&mut self, t: &mut Table, dt: f64) {
        if self.you() {
            if !self.idle() {
                let led = *self.led.get_or_insert(self.yaw);
                t.pen.bind(self.at.0, self.at.1, led);
            } else if self.led.take().is_some() {
                t.pen.free();
            }
        } else {
            t.pen.stand(self.id, [self.at.0, under(self.at), self.at.1], self.yaw);
        }
        for hand in 0..2 {
            let Some((piece, since, from)) = self.hands[hand] else { continue };
            self.hands[hand] = Some((piece, since + dt, from));
            let p = &t.pieces[piece];
            let turn = p.yaw - self.yaw;
            let k = (since / 0.45).min(1.0);
            let k = k * k * (3.0 - 2.0 * k);
            let mix = |a: [f64; 3], b: [f64; 3]| [0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * k);
            if self.you() {
                let rest = self.carried(hand, look::tall(p.what));
                let mut place = mix(from, rest);
                if let (Some(s), Some((to, y))) = (self.since, self.puts(piece)) {
                    // On its way down to where it will stand.
                    let k = (s / TOUCH).min(1.0);
                    let k = k * k * (3.0 - 2.0 * k);
                    let end = self.seen([to.0, y, to.1]);
                    place = [0, 1, 2].map(|i| place[i] + (end[i] - place[i]) * k);
                }
                let [x, y, z] = place;
                let (s, c) = self.eye.1.sin_cos();
                let up = y - self.eye.0;
                let side = if hand == 0 { HANG[0] } else { -HANG[0] };
                let at = [x - side, up * c + z * s - HANG[1], z * c - up * s - HANG[2]];
                let long = (at[0] * at[0] + at[1] * at[1] + at[2] * at[2]).sqrt();
                let at = at.map(|v| v * (1.25 / long).min(1.0));
                t.hold(piece, YOU, hand == 1, at, upright(&crate::ground::hand(OWN[hand]), turn));
                continue;
            }
            // From where the piece stood into the hand: the hand is where the clip has brought it.
            let side = if hand == 0 { REACH.0 } else { -REACH.0 };
            let first = [from[0] - side, from[1] - REACH.2, from[2] + REACH.1];
            let h = crate::ground::hand(BARS[hand]);
            let at = within(&h, mix(first, [0.0, -REACH.2, 0.0]));
            t.hold(piece, self.id, hand == 1, at, upright(&h, turn));
        }
    }

    /** Where the errand in hand will put this piece. */
    fn puts(&self, piece: usize) -> Option<(P, f64)> {
        let Some(Reach(_, _, acts)) = self.list.front() else { return None };
        acts.iter().find_map(|a| match *a {
            Act::Put(p, to) if p == piece => Some((to, under(to))),
            _ => None,
        })
    }

    /** The player lets go at once: whatever they held stands where it stood before. */
    pub fn leaves(&mut self, t: &mut Table) {
        for (piece, ..) in std::mem::take(&mut self.hands).into_iter().flatten() {
            let at = t.pieces[piece].at;
            t.put(piece, at);
        }
        self.list.clear();
        self.next();
        self.led = None;
    }
}
