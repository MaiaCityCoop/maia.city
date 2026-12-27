// The rules by themselves, for munich/gates/game-chess.test.ts: the very file that plays is asked
// how many positions there are, who has won and what he would do. The city never calls this.
use crate::board::{Board, Move};
use crate::game::{End, Game};
use crate::search::Search;
use crate::{once, Once, IN};

static TEST: Once<Game> = once();

/** Reads a position from letters that lie where messages do. */
#[no_mangle]
pub extern "C" fn chess_position(count: i32) {
    let text: String =
        IN.with(Vec::new)[..count as usize].iter().map(|&c| c as u8 as char).collect();
    let mut game = Game::new();
    game.board.read(&text);
    *TEST.with(Game::new) = Game::from(game.board);
}
#[no_mangle]
pub extern "C" fn chess_perft(depth: i32) -> f64 {
    perft(&mut TEST.with(Game::new).board, depth as u32) as f64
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

/** How the game at the board stands, for the robot of the gate: 0 whose turn it is (0 setting up, 1
 * alone, 2 yours, 3 his, 4 moving, 5 over), 1 half moves played, 2 the last of them, 3 whether the
 * player has black, 4 pieces that do not stand where they belong, 5 the square in their hand. */
#[no_mangle]
pub extern "C" fn chess_now(what: i32) -> f64 {
    let play = crate::now();
    let flat = |s: u8| ((s >> 4) * 8 + (s & 7)) as f64;
    match what {
        0 => play.state as i32 as f64,
        1 => play.game.moves.len() as f64,
        2 => play
            .game
            .moves
            .last()
            .map_or(-1.0, |m| flat(m.from) * 1000.0 + flat(m.to) * 10.0 + m.makes as f64),
        3 => f64::from(u8::from(play.black)),
        4 => play.strays() as f64,
        5 => play.lifted.map_or(-1.0, flat),
        6 => play.level as f64,
        _ => f64::from(u8::from(play.you.idle())),
    }
}

/** Games of so many half moves that can follow. */
fn perft(board: &mut Board, depth: u32) -> u64 {
    if depth == 0 {
        return 1;
    }
    let mut all = Vec::with_capacity(64);
    board.moves(false, &mut all);
    let mut count = 0;
    for m in all {
        let undo = board.make(m);
        if !board.wrong() {
            count += perft(board, depth - 1);
        }
        board.unmake(m, undo);
    }
    count
}
