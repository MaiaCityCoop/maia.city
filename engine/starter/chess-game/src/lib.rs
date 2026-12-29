//! A game of chess as a function of time. The text is its moves (e2e4 e7e5 g1f3), checked against
//! the rules; every moment is worked out from the beginning, so a film may start anywhere.
mod abi;
#[allow(dead_code)]
mod board;
mod body;
mod hand;

use abi::{Input, Placed};
use board::*;
use body::{about, add, Pose, GROUND, V};
use hand::{beaten, height, struck, Way};

const SQUARE: f32 = 0.5;
/** Seconds a beaten king stands before he falls. */
const WAITS: f32 = 0.7;

#[derive(Clone, Copy)]
struct Piece {
    what: u8,
    black: bool,
    square: u8,
    /** How manieth of its side to be taken, once it is. */
    taken: Option<usize>,
}

fn middle(square: u8) -> [f32; 2] {
    let (file, rank) = ((square & 7) as f32, (square >> 4) as f32);
    [(file - 3.5) * SQUARE, (3.5 - rank) * SQUARE]
}
/** Where the taken pieces of one side stand, on the ground beside the board. */
fn beside(black: bool, i: usize) -> [f32; 2] {
    let x = 2.6 + (i / 8) as f32 * 0.42;
    [if black { x } else { -x }, (3.5 - (i % 8) as f32) * 0.46 * if black { -1.0 } else { 1.0 }]
}
/** The same small number for the same piece, from -1 to 1. */
fn chance(i: usize, what: u32) -> f32 {
    let mut x = (i as u32 + 1).wrapping_mul(0x9E37_79B9) ^ what.wrapping_mul(0x85EB_CA6B);
    x = (x ^ (x >> 15)).wrapping_mul(0x2C1B_3C6D);
    x ^= x >> 13;
    (x % 2001) as f32 / 1000.0 - 1.0
}

struct Game {
    board: Board,
    pieces: Vec<Piece>,
    taken: [usize; 2],
}
impl Game {
    fn new() -> Game {
        let board = Board::new();
        let pieces = (0..128u8)
            .filter(|&s| s & 0x88 == 0 && board.at[s as usize] != 0)
            .map(|s| Piece { what: kind(board.at[s as usize]), black: board.at[s as usize] & BLACK != 0, square: s, taken: None })
            .collect();
        Game { board, pieces, taken: [0; 2] }
    }
    fn on(&self, square: u8) -> Option<usize> {
        self.pieces.iter().position(|p| p.square == square && p.taken.is_none())
    }
    /** The move that a word means, or why it is none. */
    fn read(&mut self, n: usize, word: &str) -> Result<Move, String> {
        let square = |w: &[u8]| match w {
            [f @ b'a'..=b'h', r @ b'1'..=b'8'] => Some((r - b'1') * 16 + f - b'a'),
            _ => None,
        };
        let b = word.as_bytes();
        let ends = (b.get(..2).and_then(square), b.get(2..4).and_then(square));
        let (Some(from), Some(to)) = ends else {
            return Err(format!("move {n}: {word} is no move; write them like e2e4"));
        };
        let makes = match b.get(4) {
            Some(b'n') => KNIGHT,
            Some(b'r') => ROOK,
            Some(b'b') => BISHOP,
            _ => QUEEN,
        };
        let fits = |m: &Move| m.from == from && m.to == to && (m.makes == 0 || m.makes == makes);
        self.board.legal().into_iter().find(fits).ok_or(format!("move {n}: {word} is against the rules here"))
    }
    /** Plays a move; answers who moves (two in castling) and who is taken. */
    fn play(&mut self, m: Move) -> Turn {
        let before = self.pieces.clone();
        let gone = if m.how == PASSING { m.from & 0x70 | m.to & 7 } else { m.to };
        let taken = self.on(gone);
        let mut moving: Vec<usize> = self.on(m.from).into_iter().collect();
        if m.how == CASTLE {
            let (from, to) = rook_of(m);
            if let Some(i) = self.on(from) {
                self.pieces[i].square = to;
                moving.push(i);
            }
        }
        if let Some(i) = taken {
            let side = usize::from(self.pieces[i].black);
            self.pieces[i].taken = Some(self.taken[side]);
            self.taken[side] += 1;
        }
        self.pieces[moving[0]].square = m.to;
        self.board.make(m);
        Turn { before, after: self.pieces.clone(), moving, taken }
    }
}

/** One move: how all stood before and after it, who moved and who was taken. */
struct Turn {
    before: Vec<Piece>,
    after: Vec<Piece>,
    moving: Vec<usize>,
    taken: Option<usize>,
}
/** How the hand works: seconds for a move, how high it lifts, how carelessly it puts down. */
struct Hand {
    pace: f32,
    lift: f32,
    loose: f32,
}
impl Turn {
    fn way(&self, k: usize, h: &Hand) -> Way {
        let n = self.moving[k];
        let [a, b] = [&self.before, &self.after].map(|all| stands(n, &all[n], h.loose));
        let mut way = Way::new(a.0, a.1, b.1, h.pace, h.lift);
        let leaps = a.0 == KNIGHT || k > 0;
        if let Some(t) = self.taken {
            way.high = way.high.min(height(self.before[t].what) * 0.5);
        }
        if leaps {
            way.leap = h.lift * 1.5 + 0.12 - way.high;
        }
        // The rook follows his king.
        way.starts += h.pace * 0.22 * k as f32;
        way
    }
    /** Where the taken one is so many seconds after the move began: struck down, then taken away
     * while the next move is made. */
    fn victim(&self, n: usize, seconds: f32, h: &Hand) -> Pose {
        let way = self.way(0, h);
        let still: Vec<(u8, V)> = (0..self.before.len())
            .filter(|i| *i != n && !self.moving.contains(i) && self.before[*i].taken.is_none())
            .map(|i| stands(i, &self.before[i], h.loose))
            .map(|(what, pose)| (what, pose.at))
            .collect();
        let (what, stood) = stands(n, &self.before[n], h.loose);
        let lies = struck(what, stood, &way, &still, seconds.min(h.pace));
        if seconds <= h.pace {
            return lies;
        }
        let mut away = Way::new(what, lies, stands(n, &self.after[n], h.loose).1, h.pace, h.lift + 0.7);
        away.takes = h.pace * 0.85;
        away.starts = 0.0;
        away.at(seconds - h.pace)
    }
}

fn game(i: &Input) -> Result<Vec<Placed>, String> {
    let lift = i.param("lift");
    let h = Hand { pace: i.param("pace").max(0.1), lift, loose: 1.0 - i.param("neat").clamp(0.0, 1.0) };
    let time = (i.seconds() - i.param("first")).max(0.0);
    let words: Vec<&str> = i.text.split_whitespace().collect();
    let now = ((time / h.pace) as usize).min(words.len());
    let mut g = Game::new();
    let mut turns = Vec::new();
    for (n, word) in words.iter().enumerate() {
        let m = g.read(n + 1, word)?;
        turns.push(g.play(m));
    }
    let since = time - now as f32 * h.pace;
    let done = match turns.get(now) {
        Some(turn) => &turn.before,
        None => &g.pieces,
    };
    let mut all: Vec<(u8, Pose)> = done.iter().enumerate().map(|(n, p)| stands(n, p, h.loose)).collect();
    if let Some(last) = now.checked_sub(1).map(|n| &turns[n]) {
        // What the last move has not finished yet.
        for (k, n) in last.moving.iter().enumerate() {
            all[*n].1 = last.way(k, &h).at(since + h.pace);
        }
        if let Some(n) = last.taken {
            all[n].1 = last.victim(n, since + h.pace, &h);
        }
    }
    if let Some(turn) = turns.get(now) {
        for (k, n) in turn.moving.iter().enumerate().filter(|_| since > 0.0) {
            all[*n].1 = turn.way(k, &h).at(since);
        }
        if let Some(n) = turn.taken {
            all[n].1 = turn.victim(n, since, &h);
        }
    } else if g.board.legal().is_empty() && g.board.checked() {
        let black = g.board.side != 0;
        if let Some(n) = done.iter().position(|p| p.what == KING && p.black == black) {
            let by = all[n].1.at;
            let close = |i: &usize| (all[*i].1.at[0] - by[0]).hypot(all[*i].1.at[2] - by[2]) < 2.0;
            let near: Vec<usize> = (0..all.len()).filter(|i| *i != n && done[*i].taken.is_none()).filter(close).collect();
            // They stand as they will: the last one's small rocking is no other fall.
            let around: Vec<(u8, Pose)> = near.iter().map(|&i| stands(i, &done[i], h.loose)).collect();
            let ahead = [0.0, 0.0, if black { 1.0 } else { -1.0 }];
            if since > WAITS {
                let poses = beaten(stands(n, &done[n], h.loose).1, ahead, &around, since - WAITS);
                for (i, pose) in std::iter::once(&n).chain(&near).zip(poses) {
                    all[*i].1 = pose;
                }
            }
        }
    }
    let placed = all.iter().enumerate().map(|(n, (what, pose))| Placed {
        part: *what as u32 - 1,
        material: u32::from(done[n].black),
        place: pose.at,
        turn: pose.turn,
        size: 1.0,
        seed: n as f32,
    });
    Ok(placed.collect())
}

fn stands(n: usize, p: &Piece, loose: f32) -> (u8, Pose) {
    let (at, y) = match p.taken {
        Some(i) => (beside(p.black, i), GROUND),
        None => (middle(p.square), 0.0),
    };
    // A knight looks at the other side; everyone stands as a hand has put them there.
    let yaw = if p.black { std::f32::consts::PI } else { 0.0 } + chance(n, 1) * 0.14 * loose;
    let off = [chance(n, 2) * 0.014 * loose, 0.0, chance(n, 3) * 0.014 * loose];
    (p.what, Pose { at: add([at[0], y, at[1]], off), turn: about([0.0, 1.0, 0.0], yaw) })
}
program!(game);
