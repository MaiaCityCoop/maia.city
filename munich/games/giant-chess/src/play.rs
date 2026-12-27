// The afternoon at the board: the old man sets up what a game has left behind and plays one through
// by himself; whoever joins him plays against him, and the two on the bench come over to watch.
use crate::board::*;
use crate::errands::{homes, of_move};
use crate::game::{End, Game};
use crate::ground::*;
use crate::men::*;
use crate::pen::{clip, noise, Pen};
use crate::search::{Search, WEAKEST};
use crate::table::Table;
use crate::talk;

/** Positions he looks at in a step: a few milliseconds, on a slow telephone too. */
const SLICE: u32 = 1500;
/** Seconds he takes at least, however plain the move is. */
const THINKS: f64 = 2.6;
/** The game he plays through when he is alone, square by square: seven moves and a mate. */
const OLD: [(u8, u8); 13] = [
    (0x14, 0x34),
    (0x64, 0x44),
    (0x06, 0x25),
    (0x63, 0x53),
    (0x05, 0x32),
    (0x72, 0x36),
    (0x01, 0x22),
    (0x66, 0x56),
    (0x25, 0x44),
    (0x36, 0x03),
    (0x32, 0x65),
    (0x74, 0x64),
    (0x22, 0x43),
];
/** Where he waits on the side of the white ones, and on the other; where the others sit and watch. */
const HIS: P = (0.35, RIM + 0.55);
const SEATS: [P; 2] = [(BENCH.0, BENCH.1 - 0.45), (BENCH.0, BENCH.1 + 0.42)];
const LOOKS: [P; 2] = [(RIM + 1.25, -0.75), (RIM + 1.3, 0.95)];
/** Metres from the middle of the board at which one is asked to play. */
const NEAR: f64 = 3.4;
/** Seconds without a word after one. */
const HUSH: f64 = 9.0;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum State {
    /** Everything goes back to where it begins. */
    Setting,
    /** He plays the old game by himself. */
    Alone,
    Yours,
    His,
    /** Somebody is walking with a piece; the game goes on when they are done. */
    Moving,
    Over,
}

/** What the city says about whoever is there. */
#[derive(Clone, Copy, Default)]
pub struct Visitor {
    pub plays: bool,
    pub at: P,
    /** How high the feet stand. */
    pub y: f64,
    pub yaw: f64,
    pub pitch: f64,
    pub eye: f64,
    pub side: f64,
    pub key: bool,
    pub points: Option<(f64, f64)>,
}

pub struct Play {
    pub t: Table,
    /** The old man first, then the two from the bench. */
    pub men: Vec<Man>,
    pub you: Man,
    pub game: Game,
    /** Which piece stands on a square, by the rules and not by where hands have brought it. */
    pub on: [Option<usize>; 128],
    pub state: State,
    /** Seconds in this state. */
    pub since: f64,
    pub plays: bool,
    /** Whether the player has the black pieces, how often either has won, and losses in a row. */
    pub black: bool,
    won: (u32, u32),
    lost: u32,
    pub level: usize,
    mind: Option<Search>,
    pause: f64,
    /** The move somebody carries out now, and what was taken with it. */
    now: Option<(Move, u8)>,
    /** The square of the piece in the player's hands, and the pawn that is to become something. */
    pub lifted: Option<u8>,
    pub becomes: Option<(Move, usize)>,
    pub pushed: bool,
    pub offered: String,
    greeted: bool,
    quiet: f64,
}

impl Play {
    pub fn new(pen: Pen, seed: u64) -> Play {
        let mut t = Table::new(pen, seed);
        let game = Game::new();
        t.lay(&game.board.at);
        let mut men = Vec::new();
        let back = std::f64::consts::PI;
        let west = -back / 2.0;
        for (i, (looks, inks)) in crate::look::PEOPLE.into_iter().enumerate() {
            let (at, yaw) = if i == 0 { ((HIS.0, -HIS.1), back) } else { (SEATS[i - 1], west) };
            t.pen.person(i as i32, looks, inks);
            t.pen.solid(true, i as f64, 0.25, 1.8);
            men.push(Man::new(i as i32, at, yaw));
        }
        let mut play = Play {
            t,
            men,
            you: Man::new(YOU, (0.0, 0.0), 0.0),
            on: homes(&game.board.at),
            game,
            state: State::Over,
            since: 0.0,
            plays: false,
            black: false,
            won: (0, 0),
            lost: 0,
            level: 1,
            mind: None,
            pause: 7.0,
            now: None,
            lifted: None,
            becomes: None,
            pushed: false,
            offered: String::new(),
            greeted: false,
            quiet: 0.0,
        };
        play.remembers();
        play.step(None, 0.0);
        play
    }

    /** The old game has just come to its end when somebody comes by: everything stands where it was
     * left, and the king lies on his side. */
    fn remembers(&mut self) {
        for (from, to) in OLD {
            let m = self.game.find(from, to, 0).unwrap();
            for errand in of_move(self, m, false) {
                let Errand::Reach(_, _, acts) = errand else { continue };
                for act in acts {
                    if let Act::Put(i, at) = act {
                        self.t.put(i, at);
                    }
                }
            }
            self.game.play(m);
        }
        let king = self.king();
        self.t.tip(king, false);
    }
    /** The king of whoever is to move. */
    fn king(&self) -> usize {
        let side = self.game.board.side;
        let at = (0..128).find(|&s| self.game.board.at[s] == KING | side).unwrap();
        self.on[at].unwrap()
    }

    pub fn goes(&mut self, state: State) {
        self.state = state;
        self.since = 0.0;
    }

    /** One step: who is there, what they do, and `dt` seconds of the afternoon. */
    pub fn step(&mut self, v: Option<Visitor>, dt: f64) {
        self.since += dt;
        self.quiet -= dt;
        let plays = v.is_some_and(|v| v.plays);
        if plays != self.plays {
            self.plays = plays;
            if plays {
                self.joins()
            } else {
                self.parts()
            }
        }
        if let Some(v) = v {
            self.meets(&v, dt);
        } else {
            self.greeted = false;
            self.wants("");
        }
        match self.state {
            State::Setting => self.sets(),
            State::Alone => self.alone(),
            State::His => self.thinks(),
            State::Yours => self.yours(v.as_ref()),
            State::Moving => self.moved(),
            State::Over => self.over(v.as_ref()),
        }
        self.walk(v.as_ref(), dt);
        self.t.falls(dt);
    }

    fn joins(&mut self) {
        self.t.pen.score(self.won.0, self.won.1);
        self.goes(State::Setting);
        self.mind = None;
        self.men[0].rests = clip::STAND;
        for (man, at) in self.men[1..].iter_mut().zip(LOOKS) {
            man.rests = clip::STAND;
            man.list = [Errand::Go(at, towards(at, (0.0, at.1 * 0.6)))].into();
        }
        if !self.all_home() {
            self.says(9.0, talk::WAITS);
        }
    }
    fn parts(&mut self) {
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
    fn meets(&mut self, v: &Visitor, dt: f64) {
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
        if self.men[0].waits > 2.0 && self.men[0].waits <= 2.0 + dt {
            self.says(4.0, talk::MAY);
        }
        // Whoever goes on standing there is taken a step aside.
        if v.plays && self.men[0].waits > 5.0 && self.you.idle() && self.lifted.is_none() {
            self.you.list.push_back(Errand::Clear(self.men[0].aims()));
            self.men[0].waits = 0.0;
        }
    }

    pub fn says(&mut self, seconds: f64, text: &str) {
        self.quiet = HUSH;
        self.t.pen.say(seconds, text);
    }
    /** Somebody does something with their hands, if these are free. */
    fn nods(&mut self, who: usize, what: usize) {
        let man = &self.men[who];
        if man.idle() && man.hands == [None; 2] && man.rests != clip::SIT {
            self.men[who].plays(&mut self.t, what);
        }
    }

    pub fn all_home(&self) -> bool {
        (0..self.t.pieces.len()).all(|i| self.t.home(i))
    }

    /** Pieces that are not on the square where the rules have them, and in nobody's hands. */
    pub fn strays(&self) -> usize {
        let wrong = |(s, i): (usize, &Option<usize>)| {
            i.is_some_and(|i| far(self.t.pieces[i].at, middle(s as u8)) > 0.1)
        };
        self.on.iter().enumerate().filter(|&p| wrong(p)).count()
    }

    /** Once everything stands where it begins: the next game, with whoever is there. */
    pub fn begins(&mut self) {
        self.game = Game::new();
        self.on = homes(&self.game.board.at);
        self.pause = 3.0;
        if !self.plays {
            self.goes(State::Alone);
            return;
        }
        self.says(5.0, talk::YOURS[usize::from(self.black)]);
        let side = self.his_side();
        self.men[0].list.push_back(side);
        self.next();
    }
    fn his_side(&self) -> Errand {
        let z = if self.black { HIS.1 } else { -HIS.1 };
        Errand::Go((HIS.0, z), towards((HIS.0, z), (0.0, 0.0)))
    }
    /** Whose turn it is now. */
    fn next(&mut self) {
        let yours = (self.game.board.side == BLACK) == self.black;
        self.goes(if yours { State::Yours } else { State::His });
        self.mind = None;
    }

    fn alone(&mut self) {
        self.men[0].rests = if self.since > 1.0 { clip::THINK } else { clip::STAND };
        if self.since < self.pause || !self.men[0].idle() {
            return;
        }
        let Some(&(from, to)) = OLD.get(self.game.moves.len()) else { return };
        let m = self.game.find(from, to, 0).unwrap();
        self.pause = 3.0 + self.t.chance() * 4.0;
        self.carries(m);
    }

    fn thinks(&mut self) {
        if !self.men[0].idle() {
            self.since = 0.0;
            return;
        }
        let salt = (self.t.chance() * 1e15) as u64;
        self.men[0].rests = clip::THINK;
        let Game { board, seen, legal, .. } = &self.game;
        let mind =
            self.mind.get_or_insert_with(|| Search::new(board, seen, legal, self.level, salt));
        if mind.think(SLICE) && self.since > THINKS {
            let m = mind.best;
            self.mind = None;
            self.carries(m);
        }
    }

    /** The old man walks to his piece and moves it. */
    fn carries(&mut self, m: Move) {
        let list = of_move(self, m, false);
        self.men[0].rests = clip::STAND;
        self.men[0].list.extend(list);
        let side = if self.plays {
            self.his_side()
        } else {
            // Alone he goes round to whoever is to move next.
            let z = if self.game.board.side == BLACK { HIS.1 } else { -HIS.1 };
            Errand::Go((HIS.0, z), towards((HIS.0, z), (0.0, 0.0)))
        };
        self.men[0].list.push_back(side);
        self.starts(m);
    }
    /** From here on the move is made, whoever carries it out. */
    pub fn starts(&mut self, m: Move) {
        let taken = if m.how == PASSING { PAWN } else { self.game.board.at[m.to as usize] };
        self.now = Some((m, taken));
        self.goes(State::Moving);
    }

    /** Waits until the piece stands, and says what there is to be said. */
    fn moved(&mut self) {
        let yours = self.plays && (self.game.board.side == BLACK) == self.black;
        let busy = |man: &Man| man.list.iter().any(|e| matches!(e, Errand::Reach(..)));
        if busy(&self.you) || busy(&self.men[0]) || self.men[0].hands != [None; 2] {
            return;
        }
        let Some((m, taken)) = self.now.take() else { return };
        self.game.play(m);
        let end = self.game.end();
        if !self.plays {
            if end == Some(End::Mate) {
                let king = self.king();
                self.t.tip(king, true);
            }
            self.goes(if end.is_some() { State::Over } else { State::Alone });
            self.pause = if end.is_some() { 14.0 } else { self.pause };
            return;
        }
        if let Some(end) = end {
            return self.ends(end, yours);
        }
        let (dice, more) = (self.t.chance(), self.t.chance());
        if let Some((his, text)) = talk::after(&self.game.board, taken, yours, dice, more) {
            if self.quiet < 0.0 || self.game.board.checked() {
                self.says(5.0, text);
                let who = if his { 0 } else { 1 + (more * 97.0) as usize % 2 };
                self.nods(who, if his { clip::TALK } else { clip::SHAKE });
            }
        }
        self.next();
    }

    fn ends(&mut self, end: End, yours: bool) {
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

    fn over(&mut self, v: Option<&Visitor>) {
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

    /** Everybody goes on with their errands. */
    fn walk(&mut self, v: Option<&Visitor>, dt: f64) {
        let mut men = std::mem::take(&mut self.men);
        if let Some(v) = v {
            self.you.yaw = v.yaw;
            self.you.eye = (v.eye, v.pitch);
            self.you.feet = Some(v.y);
            if self.you.idle() {
                self.you.at = v.at;
            }
        }
        for i in 0..men.len() {
            let rest = men.iter().filter(|m| m.id != i as i32).map(|m| (m.at, 0.34));
            let others: Vec<_> = rest.chain(v.map(|v| (v.at, 0.34))).collect();
            men[i].step(&mut self.t, &others, dt);
            if i > 0 && men[i].idle() {
                let sits = far(men[i].at, SEATS[i - 1]) < 0.02;
                men[i].rests = if sits { clip::SIT } else { clip::STAND };
            }
        }
        if self.plays {
            let others: Vec<_> = men.iter().map(|m| (m.at, 0.34)).collect();
            self.you.step(&mut self.t, &others, dt);
        }
        self.men = men;
    }
}
