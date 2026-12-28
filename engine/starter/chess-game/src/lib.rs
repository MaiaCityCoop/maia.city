//! A game of chess as a function of time. The text is its moves (e2e4 e7e5 g1f3), checked against
//! the rules; every moment is worked out from the beginning, so a film may start anywhere.
mod abi;
#[allow(dead_code)]
mod board;

use abi::{Input, Placed};
use board::*;

const SQUARE: f32 = 0.5;
/** Seconds a beaten king stands before he falls, and falls. */
const WAITS: f32 = 0.7;
const FALLS: f32 = 0.9;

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
fn ease(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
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
    fn play(&mut self, m: Move) -> (Vec<(usize, u8)>, Option<usize>) {
        let gone = if m.how == PASSING { m.from & 0x70 | m.to & 7 } else { m.to };
        let taken = self.on(gone);
        let mut moving: Vec<(usize, u8)> = self.on(m.from).map(|i| (i, m.from)).into_iter().collect();
        if m.how == CASTLE {
            let (from, to) = rook_of(m);
            if let Some(i) = self.on(from) {
                self.pieces[i].square = to;
                moving.push((i, from));
            }
        }
        if let Some(i) = taken {
            let side = usize::from(self.pieces[i].black);
            self.pieces[i].taken = Some(self.taken[side]);
            self.taken[side] += 1;
        }
        self.pieces[moving[0].0].square = m.to;
        self.board.make(m);
        (moving, taken)
    }
}

fn game(i: &Input) -> Result<Vec<Placed>, String> {
    let pace = i.param("pace").max(0.1);
    let time = (i.seconds() - i.param("first")).max(0.0) / pace;
    let words: Vec<&str> = i.text.split_whitespace().collect();
    let now = (time as usize).min(words.len());
    let mut g = Game::new();
    let mut last = (Vec::new(), None, None);
    let mut done = g.pieces.clone();
    for (n, word) in words.iter().enumerate() {
        let m = g.read(n + 1, word)?;
        let what = g.play(m);
        if n < now {
            done = g.pieces.clone();
        } else if n == now {
            last = (what.0, what.1, Some(m));
        }
    }
    let part = (time - now as f32).clamp(0.0, 1.0);
    let lift = i.param("lift");
    let loose = if i.param("neat") > 0.5 { 0.0 } else { 1.0 };
    let mut all: Vec<Placed> = done.iter().enumerate().map(|(n, p)| stands(n, p, loose)).collect();
    if last.2.is_some() {
        for &(n, from) in &last.0 {
            let (a, b) = (middle(from), middle(g_square(&last, n, &done)));
            let t = ease((part - 0.12) / 0.62);
            let high = lift * if done[n].what == KNIGHT { 1.5 } else { 1.0 };
            for (k, axis) in [(0, 0), (1, 2)] {
                all[n].place[axis] += (b[k] - a[k]) * t;
            }
            all[n].place[1] += high * (t * std::f32::consts::PI).sin();
        }
        if let Some(n) = last.1 {
            leaves(&mut all[n], &done, n, ease((part - 0.45) / 0.5), lift);
        }
    }
    if now == words.len() && g.board.legal().is_empty() && g.board.checked() {
        let black = g.board.side != 0;
        let since = (time - words.len() as f32) * pace - WAITS;
        if let Some(n) = done.iter().position(|p| p.what == KING && p.black == black) {
            falls(&mut all[n], (since / FALLS).clamp(0.0, 1.0));
        }
    }
    Ok(all)
}

/** Where the piece `n` of this move goes: the king or whoever moves, or the castling rook. */
fn g_square(last: &(Vec<(usize, u8)>, Option<usize>, Option<Move>), n: usize, done: &[Piece]) -> u8 {
    let Some(m) = last.2 else { return done[n].square };
    if last.0[0].0 == n { m.to } else { rook_of(m).1 }
}

fn stands(n: usize, p: &Piece, loose: f32) -> Placed {
    let (at, y) = match p.taken {
        Some(i) => (beside(p.black, i), -0.13),
        None => (middle(p.square), 0.0),
    };
    // A knight looks at the other side; everyone stands as a hand has put them there.
    let yaw = if p.black { std::f32::consts::PI } else { 0.0 } + chance(n, 1) * 0.14 * loose;
    Placed {
        part: p.what as u32 - 1,
        material: u32::from(p.black),
        place: [at[0] + chance(n, 2) * 0.014 * loose, y, at[1] + chance(n, 3) * 0.014 * loose],
        turn: [0.0, (yaw / 2.0).sin(), 0.0, (yaw / 2.0).cos()],
        size: 1.0,
        seed: n as f32,
    }
}

/** A taken piece is lifted over the others and put down beside the board. */
fn leaves(p: &mut Placed, all: &[Piece], n: usize, t: f32, lift: f32) {
    let black = all[n].black;
    let before = all.iter().filter(|o| o.black == black && o.taken.is_some()).count();
    let to = beside(black, before);
    p.place[0] += (to[0] - p.place[0]) * t;
    p.place[2] += (to[1] - p.place[2]) * t;
    p.place[1] = -0.13 * t + (lift + 0.75) * (t * std::f32::consts::PI).sin();
}

/** Over the edge of his foot, faster and faster, and once back a little. */
fn falls(p: &mut Placed, t: f32) {
    let flat = 1.46;
    let a = if t < 0.72 { flat * (t / 0.72).powi(3) } else { flat - 0.09 * ((t - 0.72) / 0.28 * std::f32::consts::PI).sin() };
    let foot = 0.16;
    let [_, y, _, w] = p.turn;
    let (s, c) = (a / 2.0).sin_cos();
    // Turned about the world's x axis after his own turn.
    p.turn = [s * w, c * y, s * y, c * w];
    p.place[2] += foot * (1.0 - a.cos());
    p.place[1] += foot * a.sin();
}
program!(game);
