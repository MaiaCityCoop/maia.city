// Whoever carries pieces: the old man, those who watch and lend a hand, and the player, whose feet
// and hands are led in the same way. Each has a list of errands and does one after the other.
use crate::ground::*;
use crate::pen::{clip, Pen};
use crate::table::Table;
use std::collections::VecDeque;

/** Metres from the feet to what both hands reach: to the side, ahead, and their height. */
pub const REACH: (f64, f64, f64) = (0.12, 0.46, 0.5);
/** Seconds until the hands are there and until one stands again; engine clip `reach`. */
pub const TOUCH: f64 = 0.45;
const RISES: f64 = 1.1;
/** Metres a second, and how fast one turns. */
const PACE: f64 = 1.25;
const TURN: f64 = 5.0;
pub const YOU: i32 = -1;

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
    pub way: Option<VecDeque<P>>,
    /** Seconds into the reach, and whether it has been done. */
    pub since: Option<f64>,
    pub done: bool,
    clip: usize,
    /** What he does when nothing is asked of him, and whom he looks at then. */
    pub rests: usize,
    pub faces: Option<f64>,
    /** The player's picture: eye over the feet, and how far they look up. */
    pub eye: (f64, f64),
    pub feet: Option<f64>,
    /** The way their view is led to, while their feet are. */
    pub led: Option<f64>,
    /** He does something once while he waits. */
    pub kept: bool,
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

    pub fn next(&mut self) {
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
        let (d, at) = (far(ahead, self.at), self.at);
        let k = 0.12 / d.max(0.12);
        let soon = (at.0 + (ahead.0 - at.0) * k, at.1 + (ahead.1 - at.1) * k);
        let meets = |&(q, _): &(P, f64)| far(q, soon) < 0.36 && far(q, soon) < far(q, at) - 1e-6;
        if d > 1e-3 && others.iter().any(meets) && (self.id != YOU || self.waits < 3.0) {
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
            let you = self.you();
            let last = |p: P| {
                if you {
                    return p;
                }
                let way = towards(p, at);
                (at.0 - way.sin() * long, at.1 + way.cos() * long)
            };
            // What stands about counts where his feet come to rest, not only a hand beside it.
            let mut stands = if self.way.is_none() { t.stands() } else { Vec::new() };
            stands.extend_from_slice(others);
            let good = |p: P, room: f64| {
                let (d, end) = (far(p, at), last(p));
                let room = stands.iter().fold(room, |m, &(q, r)| m.min(far(end, q) - r));
                (d > 0.34 && d < most && room > 0.09)
                    .then(|| (d - long).abs() * 1.5 + (0.3 - room).max(0.0) * 6.0)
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
}
