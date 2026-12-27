// One game of chess from its first move to its end: what has been played, and why it is over.
use crate::board::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum End {
    /** Whoever is to move has lost. */
    Mate,
    Stalemate,
    Repeated,
    Fifty,
    /** Nobody has enough left to mate with. */
    Bare,
}

pub struct Game {
    pub board: Board,
    /** Every position there has been since the last move that cannot be taken back. */
    pub seen: Vec<u64>,
    pub moves: Vec<Move>,
    pub legal: Vec<Move>,
}

impl Game {
    pub fn new() -> Game {
        Game::from(Board::new())
    }
    pub fn from(mut board: Board) -> Game {
        let legal = board.legal();
        Game { seen: vec![board.hash], moves: Vec::new(), legal, board }
    }

    pub fn play(&mut self, m: Move) {
        self.board.make(m);
        if self.board.quiet == 0 {
            self.seen.clear();
        }
        self.seen.push(self.board.hash);
        self.moves.push(m);
        self.legal = self.board.legal();
    }

    /** The move the rules know between two squares; `makes` says what a pawn becomes. */
    pub fn find(&self, from: u8, to: u8, makes: u8) -> Option<Move> {
        let fits = |m: &&Move| m.from == from && m.to == to && (m.makes == 0 || m.makes == makes);
        self.legal.iter().find(fits).copied()
    }

    pub fn end(&self) -> Option<End> {
        if self.legal.is_empty() {
            return Some(if self.board.checked() { End::Mate } else { End::Stalemate });
        }
        if self.seen.iter().filter(|&&h| h == self.board.hash).count() >= 3 {
            return Some(End::Repeated);
        }
        if self.board.quiet >= 100 {
            return Some(End::Fifty);
        }
        self.bare().then_some(End::Bare)
    }

    /** Kings alone, with one knight or bishop, or with bishops that all walk on one colour. */
    fn bare(&self) -> bool {
        let (mut knights, mut slants) = (0, [0, 0]);
        for s in (0..128u8).filter(|s| s & 0x88 == 0) {
            match kind(self.board.at[s as usize]) {
                0 | KING => {}
                KNIGHT => knights += 1,
                BISHOP => slants[((s >> 4) + s & 1) as usize] += 1,
                _ => return false,
            }
        }
        match knights {
            0 => slants[0] == 0 || slants[1] == 0,
            1 => slants == [0, 0],
            _ => false,
        }
    }
}
