// Whoever comes to the board, stays or goes: what is said to them, who gets up for them, what a won
// or a lost game means for the next one, and what the one key does.
use crate::game::End;
use crate::ground::*;
use crate::men::*;
use crate::pen::{clip, noise};
use crate::play::{Play, State, Visitor, SEATS};
use crate::search::WEAKEST;
use crate::talk;

/** Where the two from the bench stand to watch. */
const LOOKS: [P; 2] = [(RIM + 1.25, -0.75), (RIM + 1.3, 0.95)];
/** Metres from the middle of the board at which one is asked to play. */
const NEAR: f64 = 3.4;
/** Seconds without a word after one. */
const HUSH: f64 = 9.0;

impl Play {
    pub fn joins(&mut self) {
        // The city has let go of the invitation they took.
        self.offered.clear();
        self.t.pen.score(self.won.0, self.won.1);
        self.goes(State::Setting);
        self.mind = None;
        self.men[0].rests = clip::STAND;
        for (man, at) in self.men[1..].iter_mut().zip(LOOKS) {
            man.rests = clip::STAND;
            // Whoever still carries something from the last time puts it down first.
            man.list.retain(|e| matches!(e, Errand::Reach(..)));
            man.list.push_back(Errand::Go(at, towards(at, (0.0, at.1 * 0.6))));
        }
        if !self.all_home() {
            self.says(9.0, talk::WAITS);
        }
    }

    pub fn parts(&mut self) {
        let mut you = std::mem::replace(&mut self.you, Man::new(YOU, (0.0, 0.0), 0.0));
        you.leaves(&mut self.t);
        (self.lifted, self.becomes, self.mind) = (None, None, None);
        (self.won, self.lost, self.black, self.level) = ((0, 0), 0, false, 1);
        self.offered.clear();
        self.t.wipes();
        self.goes(State::Setting);
        self.says(5.0, talk::LEAVES);
        for (man, at) in self.men[1..].iter_mut().zip(SEATS) {
            man.list.push_back(Errand::Go(at, -std::f64::consts::FRAC_PI_2));
        }
    }

    /** He looks at whoever is near, and has a word for them once they stand at the board. */
    pub fn meets(&mut self, v: &Visitor, dt: f64) {
        let old = &mut self.men[0];
        let d = far(old.at, v.at);
        let looks = matches!(self.state, State::Alone | State::Over | State::Setting);
        old.faces = Some(if looks && d < 9.0 {
            towards(old.at, v.at)
        } else {
            towards(old.at, (0.0, 0.0))
        });
        if !v.plays {
            let near = far(v.at, (0.0, 0.0)) < NEAR;
            self.wants(if near { "Play a game of chess" } else { "" });
        }
        if !v.plays && !self.greeted && d < 3.6 {
            self.greeted = true;
            let i = (self.t.chance() * 3.0) as usize % 3;
            self.says(6.0, talk::GREETS[i]);
            self.nods(0, clip::TALK);
        }
        // It may as well be one of his own friends who is in his way.
        let you = v.plays && far(self.you.at, self.men[0].aims()) < 0.9;
        if you && self.men[0].waits > 2.0 && self.men[0].waits <= 2.0 + dt {
            self.says(4.0, talk::MAY);
        }
        // Whoever goes on standing there is taken a step aside.
        if you && self.men[0].waits > 5.0 && self.you.idle() && self.lifted.is_none() {
            self.you.list.push_back(Errand::Clear(self.men[0].aims()));
            self.men[0].waits = 0.0;
        }
    }

    /** Whoever has nothing to do and stands where another has been waiting to go steps aside. */
    pub fn yields(&mut self) {
        for who in 0..self.men.len() {
            if self.men[who].waits < 1.0 {
                continue;
            }
            let to = self.men[who].aims();
            for man in self.men.iter_mut().filter(|m| m.id != who as i32) {
                if man.idle() && far(man.at, to) < 0.6 {
                    man.list.push_back(Errand::Clear(to));
                }
            }
        }
    }

    pub fn says(&mut self, seconds: f64, text: &str) {
        self.quiet = HUSH;
        self.t.pen.say(seconds, text);
    }

    /** Somebody does something with their hands, if these are free. */
    pub fn nods(&mut self, who: usize, what: usize) {
        let man = &self.men[who];
        if man.idle() && man.hands == [None; 2] && man.rests != clip::SIT {
            self.men[who].plays(&mut self.t, what);
        }
    }

    pub fn ends(&mut self, end: End, yours: bool) {
        let mate = end == End::Mate;
        if mate {
            let king = self.king();
            self.t.tip(king, true);
            if yours {
                self.won.0 += 1
            } else {
                self.won.1 += 1
            }
        }
        self.lost = if mate && !yours { self.lost + 1 } else { 0 };
        if mate && yours {
            self.level = self.level.saturating_sub(1);
        } else if self.lost >= 2 {
            self.level = (self.level + 1).min(WEAKEST);
            self.lost = 0;
        }
        self.t.pen.score(self.won.0, self.won.1);
        self.says(9.0, talk::over(end, yours, self.level > 1));
        self.t.pen.gift();
        for who in 1..3 {
            self.nods(who, clip::CHEER);
        }
        let near = self.men[1].at;
        self.t.pen.sound(noise::CLAP, [near.0, 1.2, near.1], 0.5, 1.0);
        self.goes(State::Over);
    }

    pub fn over(&mut self, v: Option<&Visitor>) {
        if !self.plays {
            if self.since > self.pause {
                self.goes(State::Setting);
            }
            return;
        }
        self.wants("Play once more");
        if v.is_some_and(|v| v.key) {
            self.wants("");
            self.black = !self.black;
            self.goes(State::Setting);
        }
    }

    /** What the key does now; told only when it changes. */
    pub fn wants(&mut self, text: &str) {
        if self.offered != text {
            self.offered = text.into();
            self.t.pen.offer(text);
        }
    }
}
