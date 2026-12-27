// What is said at the board. Nobody has a name; the old man speaks, and those who watch.
use crate::board::*;
use crate::game::End;

pub const GREETS: [&str; 3] = [
    "Do you play? You take the white ones.",
    "One more person and I need not play against myself.",
    "The board is free, and so is my afternoon.",
];
pub const WAITS: &str = "Pieces first, then we play. We will have them back in a moment.";
pub const YOURS: [&str; 2] =
    ["You have the white ones. Your move.", "You have the black ones now. I begin."];
pub const LEAVES: &str = "Come back whenever you like. The board stays where it is.";
pub const MAY: &str = "May I? You are standing where my piece wants to go.";
const TAKES: [&str; 4] = [
    "That one stood all alone.",
    "I am sorry about that one.",
    "It goes to the others at the edge.",
    "Thank you. I had hoped you would not see it.",
];
const LOSES: [&str; 4] = [
    "Oh. I did not see that.",
    "Well done. That one I liked.",
    "My eyes are not what they were.",
    "Take it. I have more of them.",
];
const IDLE: [&str; 8] = [
    "Take your time. The river has it too.",
    "In summer the pieces are warm in the evening. Feel.",
    "I have played here since the bridge was painted.",
    "A knight at the rim is dim, they say.",
    "You think first and then lift. I like that.",
    "On Sundays there is a queue here.",
    "The pawns are the ones that do the walking.",
    "When it rains we wait under the bridge.",
];
const WATCH: [&str; 6] = [
    "I would have castled.",
    "He always does that.",
    "Look at the bishop. No, I say nothing.",
    "That was the only move.",
    "Now it gets interesting.",
    "He plays that every Thursday.",
];

/** What is said after a move, if anything. `yours`: the player has moved. */
pub fn after(
    board: &Board,
    taken: u8,
    yours: bool,
    dice: f64,
    more: f64,
) -> Option<(bool, &'static str)> {
    let pick = |list: &[&'static str]| list[(more * list.len() as f64) as usize % list.len()];
    if board.checked() {
        return Some((true, if yours { "Check? Let me see." } else { "Check." }));
    }
    if taken != 0 && kind(taken) != PAWN || taken != 0 && dice < 0.3 {
        return Some((true, pick(if yours { &LOSES } else { &TAKES })));
    }
    match dice {
        d if d < 0.10 => Some((true, pick(&IDLE))),
        d if d > 0.88 => Some((false, pick(&WATCH))),
        _ => None,
    }
}
pub fn over(end: End, won: bool, weaker: bool) -> &'static str {
    match (end, won) {
        (End::Mate, true) => "Checkmate. That was a fine game. My king lies down.",
        (End::Mate, false) if weaker => "Checkmate. Next time I will look out over the river more.",
        (End::Mate, false) => "Checkmate. You had me worried. Once more?",
        (End::Stalemate, _) => "Stalemate. Nobody can move, so nobody has lost.",
        (End::Repeated, _) => "The same position three times. That is a draw.",
        (End::Fifty, _) => "Fifty moves and nothing taken. We call it a draw.",
        (End::Bare, _) => "Nobody can win with that. A draw, then.",
    }
}
/** How a square is called. */
pub fn square(s: u8) -> String {
    format!("{}{}", (b'a' + (s & 7)) as char, (s >> 4) + 1)
}
