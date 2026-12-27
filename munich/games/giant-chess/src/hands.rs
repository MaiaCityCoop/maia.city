// What a man, or the player, has in his hands: how a piece comes up from the ground, how it is
// carried and how it goes down again. munich/modules/draw has the other half: the arms.
use crate::ground::{hand as hand_of, *};
use crate::look;
use crate::men::{Act, Errand::*, Man, REACH, TOUCH, YOU};
use crate::table::Table;

/** How the right and the left hand lie, in the city's people and in the player's own picture. */
const BARS: [[f64; 3]; 2] = [[-0.25, -0.1, 1.0], [0.25, -0.1, 1.0]];
const OWN: [[f64; 3]; 2] = [[-0.5, -0.62, 0.6], [0.5, -0.62, 0.6]];
/** Where the door hangs the player's hands by itself. */
const HANG: [f64; 3] = [0.21, -0.27, -0.46];

impl Man {
    pub fn does(&mut self, t: &mut Table, act: Act) {
        match act {
            Act::Take(piece) => {
                let hand = usize::from(self.hands[0].is_some());
                let p = t.pieces[piece].at;
                let from = self.seen([p.0, t.pieces[piece].y, p.1]);
                self.hands[hand] = Some((piece, 0.0, from));
                t.pieces[piece].held = true;
            }
            Act::Put(piece, to) => {
                self.drop(piece);
                t.put(piece, to);
                t.knock(piece, 1.0);
            }
        }
    }
    pub fn drop(&mut self, piece: usize) {
        for hand in &mut self.hands {
            if hand.is_some_and(|h| h.0 == piece) {
                *hand = None;
            }
        }
    }

    /** A point of the place as the body sees it: to its right, up from its feet, behind it. */
    fn seen(&self, p: [f64; 3]) -> [f64; 3] {
        let (dx, dz) = (p[0] - self.at.0, p[2] - self.at.1);
        let (s, c) = self.yaw.sin_cos();
        [dx * c + dz * s, p[1] - self.feet.unwrap_or(under(self.at)), -dx * s + dz * c]
    }

    /** Where a piece is that this hand holds, from the feet: its foot, in the body's own metres. */
    fn carried(&self, hand: usize, tall: f64) -> [f64; 3] {
        let side = if hand == 0 { 1.0 } else { -1.0 };
        if self.you() {
            return [side * 0.24, (self.eye.0 - 0.12 - tall).max(0.25), -0.62];
        }
        [side * 0.22, 0.33, -0.08]
    }

    /** Tells the city where he is and how he holds what he holds. */
    pub fn shows(&mut self, t: &mut Table, dt: f64) {
        if self.you() {
            if !self.idle() {
                let led = *self.led.get_or_insert(self.yaw);
                t.pen.bind(self.at.0, self.at.1, led);
            } else if self.led.take().is_some() {
                t.pen.free();
            }
        } else {
            t.pen.stand(self.id, [self.at.0, under(self.at), self.at.1], self.yaw);
        }
        for hand in 0..2 {
            let Some((piece, since, from)) = self.hands[hand] else { continue };
            self.hands[hand] = Some((piece, since + dt, from));
            let p = &t.pieces[piece];
            let turn = p.yaw - self.yaw;
            let k = (since / 0.45).min(1.0);
            let k = k * k * (3.0 - 2.0 * k);
            let mix = |a: [f64; 3], b: [f64; 3]| [0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * k);
            if self.you() {
                let rest = self.carried(hand, look::tall(p.what));
                let mut place = mix(from, rest);
                if let (Some(s), Some((to, y))) = (self.since, self.puts(piece)) {
                    // On its way down to where it will stand.
                    let k = (s / TOUCH).min(1.0);
                    let k = k * k * (3.0 - 2.0 * k);
                    let end = self.seen([to.0, y, to.1]);
                    place = [0, 1, 2].map(|i| place[i] + (end[i] - place[i]) * k);
                }
                let [x, y, z] = place;
                let (s, c) = self.eye.1.sin_cos();
                let up = y - self.eye.0;
                let side = if hand == 0 { HANG[0] } else { -HANG[0] };
                let at = [x - side, up * c + z * s - HANG[1], z * c - up * s - HANG[2]];
                let long = (at[0] * at[0] + at[1] * at[1] + at[2] * at[2]).sqrt();
                let at = at.map(|v| v * (1.25 / long).min(1.0));
                t.hold(piece, YOU, hand == 1, at, upright(&hand_of(OWN[hand]), turn));
                continue;
            }
            // From where the piece stood into the hand: the hand is where the clip has brought it.
            let side = if hand == 0 { REACH.0 } else { -REACH.0 };
            let first = [from[0] - side, from[1] - REACH.2, from[2] + REACH.1];
            let h = hand_of(BARS[hand]);
            let at = within(&h, mix(first, [0.0, -REACH.2, 0.0]));
            t.hold(piece, self.id, hand == 1, at, upright(&h, turn));
        }
    }

    /** Where the errand in hand will put this piece. */
    fn puts(&self, piece: usize) -> Option<(P, f64)> {
        let Some(Reach(_, _, acts)) = self.list.front() else { return None };
        acts.iter().find_map(|a| match *a {
            Act::Put(p, to) if p == piece => Some((to, under(to))),
            _ => None,
        })
    }

    /** The player lets go at once: whatever they held stands where it stood before. */
    pub fn leaves(&mut self, t: &mut Table) {
        for (piece, ..) in std::mem::take(&mut self.hands).into_iter().flatten() {
            let at = t.pieces[piece].at;
            t.put(piece, at);
        }
        self.list.clear();
        self.next();
        self.led = None;
    }
}
