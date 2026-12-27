// How the old man thinks: he looks a few moves ahead, a little longer where pieces are taken, and
// can be asked to stop at any moment and to go on later. So his thinking is cut into slices that
// are counted in positions and not in seconds, and is the same on every computer.
use crate::board::*;

const MATE: i32 = 30_000;
const MOST: i32 = 60_000;
/** Half moves he can follow at most, captures included. */
const DEEP: usize = 40;
const WORTH: [i32; 7] = [0, 100, 315, 330, 500, 920, 0];

/** How well he plays: half moves he looks ahead, positions he looks at, and how much he misjudges,
 * in hundredths of a pawn. The first is a good player of a club. */
const LEVELS: [(i32, u32, i32); 5] =
    [(5, 300_000, 14), (4, 90_000, 34), (3, 30_000, 70), (2, 8_000, 130), (1, 3_000, 220)];
pub const WEAKEST: usize = LEVELS.len() - 1;

struct Frame {
    from: usize,
    next: usize,
    end: usize,
    alpha: i32,
    beta: i32,
    best: i32,
    depth: i32,
    checked: bool,
    any: bool,
    played: Move,
    undo: Option<Undo>,
}

pub struct Search {
    board: Board,
    /** Positions there have been: to come back to one is as good as a draw. */
    seen: Vec<u64>,
    frames: Vec<Frame>,
    list: Vec<(i32, Move)>,
    gather: Vec<Move>,
    history: Vec<i32>,
    level: (i32, u32, i32),
    salt: u64,
    nodes: u32,
    depth: i32,
    top: Vec<(i32, Move)>,
    now: Move,
    pub best: Move,
    pub done: bool,
}

impl Search {
    pub fn new(board: &Board, seen: &[u64], legal: &[Move], level: usize, salt: u64) -> Search {
        let mut s = Search {
            board: board.clone(),
            seen: seen.to_vec(),
            frames: Vec::with_capacity(DEEP + 2),
            list: Vec::with_capacity(2000),
            gather: Vec::with_capacity(128),
            history: vec![0; 16 * 128],
            level: LEVELS[level.min(WEAKEST)],
            salt,
            nodes: 0,
            depth: 0,
            top: legal.iter().map(|&m| (0, m)).collect(),
            now: legal[0],
            best: legal[0],
            done: legal.len() == 1,
        };
        for i in 0..s.top.len() {
            s.top[i].0 = s.rough(s.top[i].1);
        }
        s
    }

    /** Looks at so many positions more; true when he knows what to play. */
    pub fn think(&mut self, slice: u32) -> bool {
        let until = self.nodes + slice;
        while !self.done && self.nodes < until {
            if self.frames.is_empty() {
                self.deeper();
            } else {
                self.go();
            }
            if self.nodes >= self.level.1 {
                self.done = true;
            }
        }
        self.done
    }

    /** Begins once more from the top, one half move deeper. */
    fn deeper(&mut self) {
        if self.depth > 0 {
            self.best = self.now;
        }
        self.depth += 1;
        if self.depth > self.level.0 {
            self.done = true;
            return;
        }
        let first = self.best;
        for (score, m) in self.top.iter_mut() {
            *score = if *m == first { MOST } else { *score };
        }
        self.list.clear();
        self.list.extend_from_slice(&self.top);
        let end = self.list.len();
        let checked = self.board.checked();
        self.frames.push(Frame {
            from: 0,
            next: 0,
            end,
            alpha: -MOST,
            beta: MOST,
            best: -MOST,
            depth: self.depth,
            checked,
            any: false,
            played: NO_MOVE,
            undo: None,
        });
    }

    /** Tries the next move of where he is in his thoughts, or goes back by one. */
    fn go(&mut self) {
        let ply = self.frames.len();
        let f = self.frames.last_mut().unwrap();
        if f.next < f.end && f.alpha < f.beta {
            // The most promising of what is left comes first.
            let mut k = f.next;
            for i in f.next + 1..f.end {
                if self.list[i].0 > self.list[k].0 {
                    k = i;
                }
            }
            self.list.swap(f.next, k);
            let m = self.list[f.next].1;
            f.next += 1;
            let undo = self.board.make(m);
            if self.board.wrong() {
                self.board.unmake(m, undo);
                return;
            }
            f.any = true;
            f.played = m;
            f.undo = Some(undo);
            self.nodes += 1;
            let (a, b, depth) = (-f.beta, -f.alpha, f.depth - 1);
            self.enter(ply, a, b, depth);
            return;
        }
        let value = if f.any || !f.checked && f.depth <= 0 {
            f.best
        } else if f.checked {
            ply as i32 - MATE
        } else {
            0
        };
        self.list.truncate(f.from);
        self.frames.pop();
        self.back(-value);
    }

    /** A new position; what can be said about it at once goes straight back. */
    fn enter(&mut self, ply: usize, mut alpha: i32, beta: i32, depth: i32) {
        let b = &self.board;
        if ply < DEEP && (b.quiet >= 100 || self.seen.contains(&b.hash) || self.again()) {
            return self.back(0);
        }
        let checked = self.board.checked();
        let calm = depth <= 0 && !checked;
        let mut best = -MOST;
        if calm || ply >= DEEP {
            best = self.worth();
            if best >= beta || ply >= DEEP {
                return self.back(-best);
            }
            alpha = alpha.max(best);
        }
        let from = self.list.len();
        self.gather.clear();
        self.board.moves(calm, &mut self.gather);
        for i in 0..self.gather.len() {
            let m = self.gather[i];
            let score = self.rough(m);
            self.list.push((score, m));
        }
        let end = self.list.len();
        self.frames.push(Frame {
            from,
            next: from,
            end,
            alpha,
            beta,
            best,
            // Whoever is in check is not left alone with it.
            depth: if checked && ply < 16 { depth.max(1) } else { depth },
            checked,
            any: false,
            played: NO_MOVE,
            undo: None,
        });
    }

    /** Whether this very position has come up in his thoughts already. */
    fn again(&self) -> bool {
        let hash = self.board.hash;
        self.frames.iter().any(|f| f.undo.is_some_and(|u| u.is(hash)))
    }

    /** Takes a move back and keeps what it was worth. */
    fn back(&mut self, value: i32) {
        let Some(f) = self.frames.last_mut() else { return };
        let m = f.played;
        self.board.unmake(m, f.undo.take().unwrap());
        let root = f.from == 0;
        if value > f.best {
            f.best = value;
            if root {
                self.now = m;
                if let Some(t) = self.top.iter_mut().find(|t| t.1 == m) {
                    t.0 = value;
                }
            }
        }
        f.alpha = f.alpha.max(value);
        if f.alpha >= f.beta && self.board.at[m.to as usize] == 0 {
            let k = self.board.at[m.from as usize] as usize * 128 + m.to as usize;
            self.history[k] = (self.history[k] + f.depth.max(0) * f.depth.max(0)).min(9_000);
        }
    }

    /** What a move promises before it is looked at: the best capture first. */
    fn rough(&self, m: Move) -> i32 {
        let (p, taken) = (self.board.at[m.from as usize], self.board.at[m.to as usize]);
        let loud = WORTH[kind(taken) as usize] + WORTH[m.makes as usize];
        if loud > 0 {
            10_000 + loud * 10 - WORTH[kind(p) as usize] / 10
        } else {
            self.history[p as usize * 128 + m.to as usize]
        }
    }

    /** How good a position is for whoever is to move, in hundredths of a pawn. */
    fn worth(&self) -> i32 {
        let b = &self.board;
        let (mut sum, mut heavy) = (0, 0);
        for s in (0..128u8).filter(|s| s & 0x88 == 0) {
            let k = kind(b.at[s as usize]);
            heavy += if k > PAWN && k < KING { WORTH[k as usize] } else { 0 };
        }
        for s in (0..128u8).filter(|s| s & 0x88 == 0) {
            let p = b.at[s as usize];
            if p != 0 {
                let v = WORTH[kind(p) as usize] + self.place(p, s, heavy);
                sum += if p & BLACK == 0 { v } else { -v };
            }
        }
        // What he misjudges is always the same for the same position.
        let odd = (b.hash ^ self.salt).wrapping_mul(0x2545_F491_4F6C_DD1D) >> 33;
        let sum = sum + (odd % (self.level.2 as u64 * 2 + 1)) as i32 - self.level.2;
        (if b.side == 0 { sum } else { -sum }) + 8
    }

    /** What a piece gains by where it stands. */
    fn place(&self, p: u8, s: u8, heavy: i32) -> i32 {
        let (file, white) = ((s & 7) as i32, p & BLACK == 0);
        let rank = if white { (s >> 4) as i32 } else { 7 - (s >> 4) as i32 };
        let near = |v: i32| (v * 2 - 7).abs() / 2;
        let middle = 6 - near(file) - near(rank);
        match kind(p) {
            PAWN => self.pawn(s, file, rank, white, heavy),
            KNIGHT => middle * 9 - 30,
            BISHOP => middle * 4 - 8 - if rank == 0 { 10 } else { 0 },
            ROOK => {
                if rank == 6 {
                    22
                } else {
                    (3 - near(file)) * 3
                }
            }
            QUEEN => middle * 2 - if rank > 1 && heavy > 5200 { 12 } else { 0 },
            _ if heavy < 2600 => middle * 9,
            _ => match (rank, file) {
                (0, 6) | (0, 2) => 34,
                (0, 7) | (0, 1) | (0, 0) => 24,
                (0, _) => 0,
                _ => rank * -26,
            },
        }
    }

    fn pawn(&self, s: u8, file: i32, rank: i32, white: bool, heavy: i32) -> i32 {
        let own = PAWN | if white { 0 } else { BLACK };
        let up = if white { 1 } else { -1 };
        let (mut free, mut double) = (true, 0);
        for r in 0..8i32 {
            let ahead = (r - (s >> 4) as i32) * up;
            for f in (file - 1).max(0)..=(file + 1).min(7) {
                let p = self.board.at[(r * 16 + f) as usize];
                free &= !(ahead > 0 && p == own ^ BLACK);
                double += i32::from(ahead > 0 && f == file && p == own);
            }
        }
        let middle = if (2..6).contains(&file) { 7 } else { 2 };
        let shield = if heavy > 2600 && !(2..5).contains(&file) && rank < 3 { 8 } else { 0 };
        let gain = rank * middle + shield - double * 14;
        gain + if free { rank * rank * if heavy < 2600 { 5 } else { 3 } } else { 0 }
    }
}
