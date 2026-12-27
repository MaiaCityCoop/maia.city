// A position of chess and its moves. The board is 16 wide and 8 deep, so that a step over its edge
// shows in one bit. Square 0 is a1, 7 is h1, 112 is a8.
pub const PAWN: u8 = 1;
pub const KNIGHT: u8 = 2;
pub const BISHOP: u8 = 3;
pub const ROOK: u8 = 4;
pub const QUEEN: u8 = 5;
pub const KING: u8 = 6;
/** Set in a black piece, and the side to move when it is black's turn. */
pub const BLACK: u8 = 8;
pub const NONE: u8 = 255;

pub const PLAIN: u8 = 0;
pub const DOUBLE: u8 = 1;
pub const PASSING: u8 = 2;
pub const CASTLE: u8 = 3;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Move {
    pub from: u8,
    pub to: u8,
    /** What a pawn becomes, or 0. */
    pub makes: u8,
    pub how: u8,
}
pub const NO_MOVE: Move = Move { from: 0, to: 0, makes: 0, how: 0 };

/** What a move forgets, so that it can be taken back. */
#[derive(Clone, Copy)]
pub struct Undo {
    pub taken: u8,
    castle: u8,
    ep: u8,
    quiet: u16,
    hash: u64,
}
impl Undo {
    /** Whether the position before the move was this one. */
    pub fn is(&self, hash: u64) -> bool {
        self.hash == hash
    }
}

#[derive(Clone)]
pub struct Board {
    pub at: [u8; 128],
    pub side: u8,
    /** Bits: white short, white long, black short, black long. */
    castle: u8,
    ep: u8,
    /** Half moves without a pawn and without a capture. */
    pub quiet: u16,
    kings: [u8; 2],
    pub hash: u64,
    keys: Vec<u64>,
}

const HOPS: [i16; 8] = [-33, -31, -18, -14, 14, 18, 31, 33];
const ROUND: [i16; 8] = [-17, -16, -15, -1, 1, 15, 16, 17];
const SLANT: [i16; 4] = [-17, -15, 15, 17];
const STRAIGHT: [i16; 4] = [-16, -1, 1, 16];

pub const fn kind(p: u8) -> u8 {
    p & 7
}
fn step(from: u8, by: i16) -> Option<u8> {
    let to = from as i16 + by;
    if to & !0x77 == 0 {
        Some(to as u8)
    } else {
        None
    }
}
/** Which rights to castle end when something moves from or to a square. */
fn rights(square: u8) -> u8 {
    match square {
        0 => 2,
        4 => 3,
        7 => 1,
        112 => 8,
        116 => 12,
        119 => 4,
        _ => 0,
    }
}

impl Board {
    pub fn new() -> Board {
        let mut seed = 0x9E37_79B9_7F4A_7C15u64;
        let keys = (0..16 * 128 + 200)
            .map(|_| {
                seed = seed.wrapping_add(0x9E37_79B9_7F4A_7C15);
                let mut z = seed;
                z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
                z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
                z ^ (z >> 31)
            })
            .collect();
        let mut b = Board {
            at: [0; 128],
            side: 0,
            castle: 0,
            ep: NONE,
            quiet: 0,
            kings: [NONE; 2],
            hash: 0,
            keys,
        };
        b.read("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
        b
    }

    /** Sets up a position from its usual line of text. */
    pub fn read(&mut self, fen: &str) {
        self.at = [0; 128];
        self.castle = 0;
        self.ep = NONE;
        let mut words = fen.split(' ');
        let (mut file, mut rank) = (0u8, 7u8);
        for c in words.next().unwrap_or("").chars() {
            match c {
                '/' => {
                    rank = rank.saturating_sub(1);
                    file = 0;
                }
                '1'..='8' => file += c as u8 - b'0',
                _ => {
                    let what = "pnbrqk".find(c.to_ascii_lowercase()).unwrap_or(0) as u8 + 1;
                    let colour = if c.is_ascii_lowercase() { BLACK } else { 0 };
                    let square = (rank * 16 + file) & 0x77;
                    self.at[square as usize] = what | colour;
                    if what == KING {
                        self.kings[(colour >> 3) as usize] = square;
                    }
                    file += 1;
                }
            }
        }
        self.side = if words.next() == Some("b") { BLACK } else { 0 };
        for c in words.next().unwrap_or("").chars() {
            self.castle |= "KQkq".find(c).map_or(0, |i| 1 << i);
        }
        if let [f @ b'a'..=b'h', r @ b'1'..=b'8'] = words.next().unwrap_or("").as_bytes() {
            self.ep = (r - b'1') * 16 + f - b'a';
        }
        self.quiet = words.next().and_then(|w| w.parse().ok()).unwrap_or(0);
        self.hash = self.hashed();
    }

    fn key(&self, piece: u8, square: u8) -> u64 {
        self.keys[piece as usize * 128 + square as usize]
    }
    /** Whether a pawn could take in passing; only then a position is another one for it. */
    fn passing(&self) -> u64 {
        if self.ep == NONE {
            return 0;
        }
        let back: i16 = if self.side == 0 { -16 } else { 16 };
        let taker =
            |by| step(self.ep, back + by).is_some_and(|s| self.at[s as usize] == PAWN | self.side);
        if taker(-1) || taker(1) {
            self.keys[16 * 128 + 20 + self.ep as usize]
        } else {
            0
        }
    }
    fn rest(&self) -> u64 {
        let turn = if self.side == 0 { 0 } else { self.keys[16 * 128 + 16] };
        turn ^ self.keys[16 * 128 + self.castle as usize] ^ self.passing()
    }
    fn hashed(&self) -> u64 {
        (0..128u8)
            .filter(|&s| self.at[s as usize] != 0)
            .fold(self.rest(), |h, s| h ^ self.key(self.at[s as usize], s))
    }

    pub fn attacked(&self, square: u8, by: u8) -> bool {
        let has =
            |d: i16, what: u8| step(square, d).is_some_and(|s| self.at[s as usize] == what | by);
        let up: i16 = if by == 0 { -16 } else { 16 };
        if has(up - 1, PAWN) || has(up + 1, PAWN) {
            return true;
        }
        if HOPS.iter().any(|&d| has(d, KNIGHT)) || ROUND.iter().any(|&d| has(d, KING)) {
            return true;
        }
        let sees = |ways: &[i16], what: u8| {
            ways.iter().any(|&d| {
                let mut s = square;
                while let Some(to) = step(s, d) {
                    let p = self.at[to as usize];
                    if p != 0 {
                        return p == what | by || p == QUEEN | by;
                    }
                    s = to;
                }
                false
            })
        };
        sees(&SLANT, BISHOP) || sees(&STRAIGHT, ROOK)
    }
    pub fn checked(&self) -> bool {
        self.attacked(self.kings[(self.side >> 3) as usize], self.side ^ BLACK)
    }
    /** Whether whoever has just moved left their own king where it can be taken. */
    pub fn wrong(&self) -> bool {
        let moved = self.side ^ BLACK;
        self.attacked(self.kings[(moved >> 3) as usize], self.side)
    }

    /** Adds every move that only a check could still forbid; `loud`: only what takes or makes. */
    pub fn moves(&self, loud: bool, out: &mut Vec<Move>) {
        for from in (0..128u8).filter(|s| s & 0x88 == 0) {
            let p = self.at[from as usize];
            if p == 0 || p & BLACK != self.side {
                continue;
            }
            match kind(p) {
                PAWN => self.pawn(from, loud, out),
                KNIGHT => self.hop(from, &HOPS, false, loud, out),
                BISHOP => self.hop(from, &SLANT, true, loud, out),
                ROOK => self.hop(from, &STRAIGHT, true, loud, out),
                QUEEN => self.hop(from, &ROUND, true, loud, out),
                _ => {
                    self.hop(from, &ROUND, false, loud, out);
                    if !loud {
                        self.castles(from, out);
                    }
                }
            }
        }
    }

    fn hop(&self, from: u8, ways: &[i16], far: bool, loud: bool, out: &mut Vec<Move>) {
        for &d in ways {
            let mut s = from;
            while let Some(to) = step(s, d) {
                let p = self.at[to as usize];
                if if p == 0 { !loud } else { p & BLACK != self.side } {
                    out.push(Move { from, to, makes: 0, how: PLAIN });
                }
                if p != 0 || !far {
                    break;
                }
                s = to;
            }
        }
    }

    fn pawn(&self, from: u8, loud: bool, out: &mut Vec<Move>) {
        let (up, home, last) = if self.side == 0 { (16, 1, 7) } else { (-16, 6, 0) };
        let mut put = |to: u8, how: u8| {
            if to >> 4 == last {
                for makes in [QUEEN, KNIGHT, ROOK, BISHOP] {
                    out.push(Move { from, to, makes, how });
                }
            } else {
                out.push(Move { from, to, makes: 0, how });
            }
        };
        if let Some(to) = step(from, up) {
            if self.at[to as usize] == 0 {
                if !loud || to >> 4 == last {
                    put(to, PLAIN);
                }
                let two = step(to, up).filter(|&s| from >> 4 == home && self.at[s as usize] == 0);
                if let Some(two) = two.filter(|_| !loud) {
                    put(two, DOUBLE);
                }
            }
        }
        for d in [up - 1, up + 1] {
            if let Some(to) = step(from, d) {
                let p = self.at[to as usize];
                if p != 0 && p & BLACK != self.side {
                    put(to, PLAIN);
                } else if to == self.ep {
                    put(to, PASSING);
                }
            }
        }
    }

    fn castles(&self, from: u8, out: &mut Vec<Move>) {
        let own = if self.side == 0 { self.castle } else { self.castle >> 2 };
        let foe = self.side ^ BLACK;
        let empty = |list: &[u8]| list.iter().all(|&i| self.at[(from + i - 4) as usize] == 0);
        if own & 3 == 0 || self.attacked(from, foe) {
            return;
        }
        if own & 1 != 0 && empty(&[5, 6]) && !self.attacked(from + 1, foe) {
            out.push(Move { from, to: from + 2, makes: 0, how: CASTLE });
        }
        if own & 2 != 0 && empty(&[1, 2, 3]) && !self.attacked(from - 1, foe) {
            out.push(Move { from, to: from - 2, makes: 0, how: CASTLE });
        }
    }

    fn put(&mut self, square: u8, p: u8) {
        let was = self.at[square as usize];
        if was != 0 {
            self.hash ^= self.key(was, square);
        }
        if p != 0 {
            self.hash ^= self.key(p, square);
        }
        self.at[square as usize] = p;
    }

    pub fn make(&mut self, m: Move) -> Undo {
        let p = self.at[m.from as usize];
        let undo = Undo {
            taken: self.at[m.to as usize],
            castle: self.castle,
            ep: self.ep,
            quiet: self.quiet,
            hash: self.hash,
        };
        self.hash ^= self.rest();
        self.quiet = if undo.taken != 0 || kind(p) == PAWN { 0 } else { self.quiet + 1 };
        self.put(m.from, 0);
        self.put(m.to, if m.makes != 0 { m.makes | self.side } else { p });
        if kind(p) == KING {
            self.kings[(self.side >> 3) as usize] = m.to;
        }
        if m.how == PASSING {
            self.put(m.from & 0x70 | m.to & 7, 0);
        } else if m.how == CASTLE {
            let (from, to) = rook_of(m);
            self.put(from, 0);
            self.put(to, ROOK | self.side);
        }
        self.castle &= !(rights(m.from) | rights(m.to));
        self.ep = if m.how == DOUBLE { (m.from + m.to) / 2 } else { NONE };
        self.side ^= BLACK;
        self.hash ^= self.rest();
        undo
    }

    pub fn unmake(&mut self, m: Move, undo: Undo) {
        self.side ^= BLACK;
        let p = if m.makes != 0 { PAWN | self.side } else { self.at[m.to as usize] };
        self.at[m.from as usize] = p;
        self.at[m.to as usize] = undo.taken;
        if kind(p) == KING {
            self.kings[(self.side >> 3) as usize] = m.from;
        }
        if m.how == PASSING {
            self.at[(m.from & 0x70 | m.to & 7) as usize] = PAWN | self.side ^ BLACK;
        } else if m.how == CASTLE {
            let (from, to) = rook_of(m);
            self.at[to as usize] = 0;
            self.at[from as usize] = ROOK | self.side;
        }
        self.castle = undo.castle;
        self.ep = undo.ep;
        self.quiet = undo.quiet;
        self.hash = undo.hash;
    }

    /** Every move that the rules allow. */
    pub fn legal(&mut self) -> Vec<Move> {
        let mut all = Vec::with_capacity(64);
        self.moves(false, &mut all);
        all.retain(|&m| {
            let undo = self.make(m);
            let fine = !self.wrong();
            self.unmake(m, undo);
            fine
        });
        all
    }

    /** How many positions there are after so many half moves: known numbers, for the gate. */
    pub fn perft(&mut self, depth: u32) -> u64 {
        if depth == 0 {
            return 1;
        }
        let mut all = Vec::with_capacity(64);
        self.moves(false, &mut all);
        let mut count = 0;
        for m in all {
            let undo = self.make(m);
            if !self.wrong() {
                count += self.perft(depth - 1);
            }
            self.unmake(m, undo);
        }
        count
    }
}

/** Where the rook of a castling stands before and after it. */
pub fn rook_of(m: Move) -> (u8, u8) {
    if m.to > m.from {
        (m.from + 3, m.from + 1)
    } else {
        (m.from - 4, m.from - 1)
    }
}
