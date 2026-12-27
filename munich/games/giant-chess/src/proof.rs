// The rules by themselves, for munich/gates/game-chess.test.ts: the very file that plays is asked
// how many positions there are, who has won and what the old man would do. The city never calls this.
use crate::board::Move;
use crate::game::{End, Game};
use crate::search::Search;
use crate::{once, Once, IN};

static TEST: Once<Game> = once();

/** Reads a position from letters that lie where messages do. */
#[no_mangle]
pub extern "C" fn chess_position(count: i32) {
    let text: String = IN.with(Vec::new)[..count as usize].iter().map(|&c| c as u8 as char).collect();
    let mut game = Game::new();
    game.board.read(&text);
    *TEST.with(Game::new) = Game::from(game.board);
}
#[no_mangle]
pub extern "C" fn chess_perft(depth: i32) -> f64 {
    TEST.with(Game::new).board.perft(depth as u32) as f64
}
/** Squares count from a1 to h8, row by row. Says whether the move was one. */
#[no_mangle]
pub extern "C" fn chess_play(from: i32, to: i32, makes: i32) -> i32 {
    let game = TEST.with(Game::new);
    let wide = |s: i32| (s / 8 * 16 + s % 8) as u8;
    let found = game.find(wide(from), wide(to), makes as u8);
    found.map(|m| game.play(m)).is_some().into()
}
/** 0 goes on, 1 mate, 2 stalemate, 3 repeated, 4 fifty moves, 5 nothing to mate with. */
#[no_mangle]
pub extern "C" fn chess_end() -> i32 {
    match TEST.with(Game::new).end() {
        None => 0,
        Some(End::Mate) => 1,
        Some(End::Stalemate) => 2,
        Some(End::Repeated) => 3,
        Some(End::Fifty) => 4,
        Some(End::Bare) => 5,
    }
}
/** What he would play at this level, thought in slices of so many positions, and how he says it:
 * from, to and what a pawn becomes, in one number. */
#[no_mangle]
pub extern "C" fn chess_think(level: i32, slice: i32) -> i32 {
    let game = TEST.with(Game::new);
    let mut mind = Search::new(&game.board, &game.seen, &game.legal, level as usize, 7);
    while !mind.think(slice as u32) {}
    let Move { from, to, makes, .. } = mind.best;
    let flat = |s: u8| (s >> 4) as i32 * 8 + (s & 7) as i32;
    flat(from) * 1000 + flat(to) * 10 + makes as i32
}
