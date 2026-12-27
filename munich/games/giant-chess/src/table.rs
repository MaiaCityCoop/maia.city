// The thirty-two pieces as things that stand somewhere: on a square, among those that are taken, in
// somebody's hands or on their side. Who may move where is told in game.rs.
use crate::board::{BLACK, KNIGHT, QUEEN};
use crate::ground::*;
use crate::look;
use crate::pen::{noise, Pen};

pub struct Piece {
    pub what: u8,
    pub black: bool,
    pub at: P,
    pub y: f64,
    pub yaw: f64,
    pub held: bool,
    /** Its square when a game begins; a queen out of the chest has none. */
    pub home: Option<u8>,
    /** Which way it lies on its side, and for how many seconds it has been falling. */
    fallen: Option<(f64, f64)>,
}

pub struct Table {
    pub pen: Pen,
    pub pieces: Vec<Piece>,
    pub ways: Ways,
    dice: u64,
    /** The chalk that lies there now, and whether there is any at all. */
    marked: (Option<P>, Vec<P>),
    chalk: bool,
}

/** Numbers of the things: a piece has two, for a knight's head is one of its own. */
const FIRST: usize = 100;
const MARKS: usize = 28;

impl Table {
    pub fn new(mut pen: Pen, seed: u64) -> Table {
        look::make(&mut pen);
        let level = [0.0, 0.0, 0.0];
        for (id, shape) in [(0, look::BOARD), (1, look::FRAME)] {
            pen.thing(id, shape);
            pen.place(id, level, level);
        }
        let on = |p: P| [p.0, land(p.0, p.1), p.1];
        pen.thing(2, look::TRUNK);
        pen.place(2, on(CHEST), [CHEST_TURN, 0.0, 0.0]);
        pen.thing(3, look::SEAT);
        pen.place(3, on(BENCH), [std::f64::consts::FRAC_PI_2, 0.0, 0.0]);
        Table {
            marked: (None, Vec::new()),
            chalk: false,
            pen,
            pieces: Vec::new(),
            ways: Ways::new(),
            dice: seed | 1,
        }
    }

    /** A number from 0 to 1 that falls as the seed says. */
    pub fn chance(&mut self) -> f64 {
        self.dice ^= self.dice << 13;
        self.dice ^= self.dice >> 7;
        self.dice ^= self.dice << 17;
        (self.dice >> 11) as f64 / (1u64 << 53) as f64
    }

    pub fn add(&mut self, what: u8, black: bool, home: Option<u8>, at: P) -> usize {
        let i = self.pieces.len();
        let p = Piece { what, black, at, y: 0.0, yaw: 0.0, held: false, home, fallen: None };
        self.pieces.push(p);
        for (k, id) in self.ids(i).enumerate() {
            let shape = if k == 0 { what } else { look::HORSE as u8 };
            self.pen.thing(id, look::shape_of(shape, black));
        }
        self.pen.solid(false, (FIRST + i * 2) as f64, look::wide(what), look::tall(what));
        self.put(i, at);
        i
    }
    fn ids(&self, i: usize) -> impl Iterator<Item = usize> + use<> {
        let first = FIRST + i * 2;
        first..first + if self.pieces[i].what == KNIGHT { 2 } else { 1 }
    }
    /** All ids of a piece that somebody holds in the same way. */
    pub fn hold(&mut self, i: usize, who: i32, left: bool, at: [f64; 3], turn: [f64; 3]) {
        for id in self.ids(i) {
            self.pen.hold(id, who, left, at, turn);
        }
    }

    /** Puts a piece down. Nobody puts one down as straight as a ruler would. */
    pub fn put(&mut self, i: usize, to: P) {
        let (a, b, c) = (self.chance() - 0.5, self.chance() - 0.5, self.chance() - 0.5);
        let p = &mut self.pieces[i];
        p.at = (to.0 + a * 0.024, to.1 + b * 0.024);
        p.y = under(p.at);
        p.yaw = c * 0.22 + if p.black { std::f64::consts::PI } else { 0.0 };
        p.held = false;
        p.fallen = None;
        self.shows(i);
    }
    fn shows(&mut self, i: usize) {
        let p = &self.pieces[i];
        let (mut at, mut turn) = ([p.at.0, p.y, p.at.1], [p.yaw, 0.0, 0.0]);
        if let Some((way, since)) = p.fallen {
            // Over the rim of its foot, faster and faster, until it lies.
            let lies = std::f64::consts::FRAC_PI_2;
            let a = ((since / 0.45).powi(2) * lies).min(lies);
            let r = look::wide(p.what);
            let slip = r * (1.0 - a.cos());
            at = [at[0] + way.sin() * slip, at[1] + r * a.sin(), at[2] - way.cos() * slip];
            turn = [way, -a, 0.0];
        }
        for id in self.ids(i) {
            self.pen.place(id, at, turn);
        }
    }
    pub fn knock(&mut self, i: usize, loud: f64) {
        let p = &self.pieces[i];
        let at = [p.at.0, p.y + 0.05, p.at.1];
        let deep = 0.78 - look::tall(p.what) * 0.28 + p.at.0 * 0.01;
        self.pen.sound(noise::WOOD, at, 0.85 * loud, deep);
        self.pen.sound(noise::STONE, at, 0.5 * loud, deep + 0.25);
    }

    /** Lays a piece down where there is room for it, else it stays as it is. */
    pub fn tip(&mut self, i: usize, falls: bool) {
        let (at, long) = (self.pieces[i].at, look::tall(self.pieces[i].what));
        let clear = |way: f64| {
            let all = self.stands();
            (2..=8).map(|k| k as f64 / 8.0 * long).fold(9.0, |m: f64, d| {
                let q = (at.0 + way.sin() * d, at.1 - way.cos() * d);
                all.iter().filter(|s| far(s.0, at) > 0.05).fold(m, |m, s| m.min(far(q, s.0) - s.1))
            })
        };
        let ways = (0..16).map(|k| k as f64 * std::f64::consts::PI / 8.0);
        let best =
            ways.map(|w| (clear(w), w))
                .fold((0.09, None), |b, (c, w)| if c > b.0 { (c, Some(w)) } else { b });
        if let Some(way) = best.1 {
            self.pieces[i].fallen = Some((way, if falls { 0.0 } else { 0.55 }));
            self.shows(i);
        }
        if falls {
            self.knock(i, 1.0);
        }
    }
    pub fn falls(&mut self, dt: f64) {
        for i in 0..self.pieces.len() {
            if let Some((_, since)) = self.pieces[i].fallen.as_mut().filter(|f| f.1 < 0.6) {
                *since += dt;
                self.shows(i);
            }
        }
    }

    /** Everything that stands about, with how much room it takes. */
    pub fn stands(&self) -> Vec<(P, f64)> {
        let there = self.pieces.iter().filter(|p| !p.held);
        there.map(|p| (p.at, look::wide(p.what))).collect()
    }
    /** Where a piece belongs when a game begins: its square, or the lid of the chest. */
    pub fn goal(&self, i: usize) -> P {
        let p = &self.pieces[i];
        p.home.map_or(lid(i), middle)
    }
    pub fn home(&self, i: usize) -> bool {
        let p = &self.pieces[i];
        !p.held && p.fallen.is_none() && far(p.at, self.goal(i)) < 0.05
    }
    /** Whether nothing else stands where a piece belongs. */
    pub fn open(&self, i: usize) -> bool {
        let (goal, own) = (self.goal(i), self.pieces[i].at);
        self.stands().iter().all(|&(q, r)| q == own || far(q, goal) > r + 0.13)
    }
    pub fn free(&self, at: P) -> bool {
        self.stands().iter().all(|&(q, r)| far(q, at) > r + 0.13)
    }
    /** A free place at the edge for a piece that is taken. */
    pub fn aside(&self, black: bool, kept: &[P]) -> P {
        let open = |p: &P| self.free(*p) && kept.iter().all(|k| far(*k, *p) > 0.2);
        (0..24).map(|i| edge(black, i)).find(open).unwrap_or(edge(black, 23))
    }
    /** A piece of this kind that is out of the game: from the edge, or a new one on the chest. */
    pub fn spare(&mut self, what: u8, black: bool, plays: impl Fn(usize) -> bool) -> usize {
        let fits = |i: &usize| {
            let p = &self.pieces[*i];
            p.what == what && p.black == black && !p.held && !plays(*i)
        };
        let old = (0..self.pieces.len()).rev().find(fits);
        old.unwrap_or_else(|| self.add(what, black, None, lid(self.pieces.len())))
    }

    /** Chalk for the eye: a ring round what one looks at, and dots where the piece may go. */
    pub fn marks(&mut self, ring: Option<P>, dots: &[P]) {
        if self.marked.0 == ring && self.marked.1 == dots && self.marked.1.len() == dots.len() {
            return;
        }
        if !self.chalk {
            self.chalk = true;
            self.pen.thing(4, look::RING);
            for i in 0..MARKS {
                self.pen.thing(5 + i, look::MARK);
            }
        }
        self.marked = (ring, dots.to_vec());
        let at = |p: Option<P>| p.map_or([0.0, -0.3, 0.0], |p| [p.0, TOP + 0.004, p.1]);
        self.pen.place(4, at(ring), [0.0; 3]);
        for i in 0..MARKS {
            self.pen.place(5 + i, at(dots.get(i).copied()), [0.0; 3]);
        }
    }

    /** Nobody plays any more: there is nothing to be marked. */
    pub fn wipes(&mut self) {
        if std::mem::take(&mut self.chalk) {
            (4..5 + MARKS).for_each(|id| self.pen.gone(id));
            self.marked = (None, Vec::new());
        }
    }

    /** All pieces as a game begins. */
    pub fn lay(&mut self, order: &[u8; 128]) {
        for home in (0..128u8).filter(|&s| s & 0x88 == 0 && order[s as usize] != 0) {
            let p = order[home as usize];
            self.add(p & 7, p & BLACK != 0, Some(home), middle(home));
        }
        // Two more queens wait on the chest for pawns that come through.
        for black in [false, true] {
            self.add(QUEEN, black, None, lid(self.pieces.len()));
        }
    }
}
