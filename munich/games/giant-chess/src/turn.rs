// The player's move: what they look at or point at, what the key does with it, and how their piece
// gets from their hands to its square.
use crate::board::*;
use crate::errands::of_move;
use crate::ground::*;
use crate::look;
use crate::men::{Act, Errand};
use crate::play::{Play, State, Visitor};
use crate::talk;

/** How far beside a piece one may look, and point, and still mean it: radians. */
const LOOKS: f64 = 0.3;
const POINTS: f64 = 0.14;
/** Metres from the middle of the board to where a player stands between two moves. */
const HOME: f64 = RIM + 0.75;
const BECOMES: [u8; 4] = [QUEEN, KNIGHT, ROOK, BISHOP];

/** Which of these points lies nearest to a way to look, seen from an eye. */
fn meant(v: &Visitor, (yaw, pitch): (f64, f64), all: &[(u8, [f64; 3])], most: f64) -> Option<u8> {
    let way = [yaw.sin() * pitch.cos(), pitch.sin(), -yaw.cos() * pitch.cos()];
    let eye = [v.at.0, v.y + v.eye, v.at.1];
    let off = |p: &[f64; 3]| {
        let d = [0, 1, 2].map(|i| p[i] - eye[i]);
        let long = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(0.01);
        let along = (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / long;
        // What is near fills more of the picture: half a square of room goes with it.
        (along.clamp(-1.0, 1.0).acos() - 0.12 / long).max(along.acos() * 0.2)
    };
    let best = all.iter().map(|(s, p)| (off(p), *s)).min_by(|a, b| a.0.total_cmp(&b.0))?;
    (best.0 < most).then_some(best.1)
}

impl Play {
    fn may(&self, from: u8) -> Vec<u8> {
        let mut all: Vec<u8> =
            self.game.legal.iter().filter(|m| m.from == from).map(|m| m.to).collect();
        all.dedup();
        all
    }

    /** What the player can mean now: their pieces that may move, or the squares for the one they
     * hold and the one it came from. */
    fn choices(&self) -> Vec<(u8, [f64; 3])> {
        let on = |s: u8, up: f64| (s, [middle(s).0, TOP + up, middle(s).1]);
        if let Some(from) = self.lifted {
            return self.may(from).into_iter().chain([from]).map(|s| on(s, 0.05)).collect();
        }
        let mut all: Vec<u8> = self.game.legal.iter().map(|m| m.from).collect();
        all.sort_unstable();
        all.dedup();
        let up = |s: u8| look::tall(kind(self.game.board.at[s as usize])) * 0.5;
        all.into_iter().map(|s| on(s, up(s))).collect()
    }

    pub fn yours(&mut self, v: Option<&Visitor>) {
        let Some(v) = v else { return };
        if self.becomes.is_some() {
            return self.chooses(v);
        }
        if !self.you.idle() {
            self.wants("");
            self.t.marks(None, &[]);
            return;
        }
        let all = self.choices();
        let looked = meant(v, (v.yaw, v.pitch), &all, LOOKS);
        let pointed = v.points.and_then(|way| meant(v, way, &all, POINTS));
        let dots: Vec<P> = match self.lifted {
            Some(from) => self.may(from).into_iter().map(middle).collect(),
            None => Vec::new(),
        };
        self.t.marks(looked.map(middle), &dots);
        let text = looked.map_or(String::new(), |s| self.names(s));
        self.wants(&text);
        // A thumb that points presses the key as well; then what it points at is meant.
        let chosen = if v.points.is_some() { pointed } else { looked.filter(|_| v.key) };
        if let Some(square) = chosen {
            self.picks(square);
        }
    }
    fn names(&self, s: u8) -> String {
        let at = &self.game.board.at;
        let name = |s: u8| look::name(kind(at[s as usize]));
        match self.lifted {
            Some(from) if from == s => format!("Put the {} back", name(from)),
            Some(_) if at[s as usize] != 0 => {
                format!("Take the {} on {}", name(s), talk::square(s))
            }
            Some(_) => format!("Put it on {}", talk::square(s)),
            None => format!("Lift the {} on {}", name(s), talk::square(s)),
        }
    }

    fn picks(&mut self, s: u8) {
        self.t.marks(None, &[]);
        self.wants("");
        let Some(from) = self.lifted else {
            let i = self.on[s as usize].unwrap();
            self.lifted = Some(s);
            let at = self.t.pieces[i].at;
            self.you.list.push_back(Errand::Reach(at, false, vec![Act::Take(i)]));
            self.you.list.push_back(Errand::Clear(middle(s)));
            return;
        };
        if from == s {
            let i = self.on[s as usize].unwrap();
            self.lifted = None;
            self.you.list.push_back(Errand::Reach(middle(s), false, vec![Act::Put(i, middle(s))]));
            self.you.list.push_back(Errand::Clear(middle(s)));
            return;
        }
        let m = self.game.find(from, s, 0).or_else(|| self.game.find(from, s, QUEEN));
        let Some(m) = m else { return };
        if m.makes != 0 {
            self.becomes = Some((m, 0));
            self.pushed = true;
        } else {
            self.puts(m);
        }
    }

    fn puts(&mut self, m: Move) {
        self.lifted = None;
        self.wants("");
        let list = of_move(self, m, true);
        self.you.list.extend(list);
        // Back to their own side, a little towards where they have just been: from between the
        // pieces nobody sees how the game stands.
        let side = if self.black { -HOME } else { HOME };
        let at = (middle(m.to).0 * 0.3, side);
        self.you.list.push_back(Errand::Go(at, towards(at, (0.0, 0.0))));
        self.starts(m);
    }

    /** A pawn has come to the end of the board: the stick says what it becomes, the key says so. */
    fn chooses(&mut self, v: &Visitor) {
        let Some((m, at)) = self.becomes else { return };
        self.you.list = [Errand::Wait(1.0)].into();
        let pushes = v.side.abs() > 0.5;
        let mut at = at;
        if pushes && !self.pushed {
            at = (at + if v.side > 0.0 { 1 } else { 3 }) % 4;
            self.becomes = Some((m, at));
        }
        self.pushed = pushes;
        self.wants(&format!("Make it a {} (left, right: another)", look::name(BECOMES[at])));
        if v.key && self.since > 0.0 {
            self.becomes = None;
            self.you.list.clear();
            self.puts(Move { makes: BECOMES[at], ..m });
        }
    }
    pub fn yours_now(&self) -> bool {
        self.plays && self.state == State::Yours && self.you.idle()
    }
}
