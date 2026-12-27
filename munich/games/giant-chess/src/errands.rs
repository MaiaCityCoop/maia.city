// What a move means for hands and feet: which piece is taken up, where it goes, and what happens to
// one that is taken; and how everything gets back to its place after a game.
use crate::board::*;
use crate::ground::*;
use crate::men::{Act, Errand, Man};
use crate::play::{Play, State};

/** Which piece stands on which square when a game begins: as Table::lay has numbered them. */
pub fn homes(order: &[u8; 128]) -> [Option<usize>; 128] {
    let mut on = [None; 128];
    let all = (0..128).filter(|s| s & 0x88 == 0 && order[*s] != 0);
    for (i, square) in all.enumerate() {
        on[square] = Some(i);
    }
    on
}

/** The errands of a move, and the new order on the board. `held`: the piece is in the hand. */
pub fn of_move(p: &mut Play, m: Move, held: bool) -> Vec<Errand> {
    let mut i = p.on[m.from as usize].unwrap();
    let to = middle(m.to);
    let mut list = Vec::new();
    let mut kept = Vec::new();
    if !held {
        list.push(Errand::Reach(p.t.pieces[i].at, false, vec![Act::Take(i)]));
    }
    let struck = if m.how == PASSING { m.from & 0x70 | m.to & 7 } else { m.to };
    let victim = p.on[struck as usize].take();
    if m.makes != 0 {
        // The pawn goes to the edge, and what it becomes comes from there or from the chest.
        let black = p.t.pieces[i].black;
        let edge = p.t.aside(black, &kept);
        kept.push(edge);
        list.push(Errand::Reach(edge, false, vec![Act::Put(i, edge)]));
        let on = p.on;
        i = p.t.spare(m.makes, black, |k| on.contains(&Some(k)));
        list.push(Errand::Reach(p.t.pieces[i].at, false, vec![Act::Take(i)]));
    }
    let aside = victim.map(|v| (v, p.t.aside(p.t.pieces[v].black, &kept)));
    match aside {
        Some((v, edge)) if m.how == PASSING => {
            list.push(Errand::Reach(to, false, vec![Act::Put(i, to)]));
            list.push(Errand::Reach(p.t.pieces[v].at, false, vec![Act::Take(v)]));
            list.push(Errand::Reach(edge, false, vec![Act::Put(v, edge)]));
        }
        Some((v, edge)) => {
            list.push(Errand::Reach(to, false, vec![Act::Take(v), Act::Put(i, to)]));
            list.push(Errand::Reach(edge, true, vec![Act::Put(v, edge)]));
        }
        None => list.push(Errand::Reach(to, false, vec![Act::Put(i, to)])),
    }
    if m.how == CASTLE {
        let (from, beside) = rook_of(m);
        let rook = p.on[from as usize].take().unwrap();
        list.push(Errand::Reach(p.t.pieces[rook].at, false, vec![Act::Take(rook)]));
        list.push(Errand::Reach(middle(beside), false, vec![Act::Put(rook, middle(beside))]));
        p.on[beside as usize] = Some(rook);
    }
    p.on[m.from as usize] = None;
    p.on[m.to as usize] = Some(i);
    list
}

/** Whether somebody already has to do with a piece. */
fn meant(men: &[Man], piece: usize) -> bool {
    let of = |a: &Act| matches!(*a, Act::Take(i) | Act::Put(i, _) if i == piece);
    let asks = |e: &Errand| matches!(e, Errand::Reach(_, _, acts) if acts.iter().any(of));
    men.iter().any(|m| m.holds(piece) || m.list.iter().any(asks))
}

impl Play {
    /** Everybody who has free hands brings two pieces home, and again, until all stand. */
    pub fn sets(&mut self) {
        let hands = if self.plays { 3 } else { 1 };
        let mut busy = false;
        for who in 0..hands {
            let errands = |m: &Man| m.list.iter().any(|e| matches!(e, Errand::Reach(..)));
            if errands(&self.men[who]) || self.men[who].hands != [None; 2] {
                busy = true;
                continue;
            }
            // Whoever is on the way to somewhere only to stand there helps first.
            let lost: Vec<usize> = (0..self.t.pieces.len())
                .filter(|&i| !self.t.home(i) && !meant(&self.men, i))
                .collect();
            let from = self.men[who].at;
            let near = |list: &[usize], p: P| {
                let d = |&i: &usize| far(self.t.pieces[i].at, p);
                list.iter().min_by(|a, b| d(a).total_cmp(&d(b))).copied()
            };
            let ready: Vec<usize> = lost.iter().copied().filter(|&i| self.t.open(i)).collect();
            let Some(first) = near(&ready, from) else {
                if let (Some(&i), false) = (lost.first(), busy) {
                    // Two stand on each other's places: one of them waits at the edge.
                    let edge = self.t.aside(self.t.pieces[i].black, &[]);
                    let all = [(i, edge)];
                    self.brings(who, &all);
                    busy = true;
                }
                continue;
            };
            let more: Vec<usize> = ready.into_iter().filter(|&i| i != first).collect();
            let at = self.t.pieces[first].at;
            let second = near(&more, at).filter(|&i| far(self.t.pieces[i].at, at) < 1.8);
            let goal = |i: usize| (i, self.t.goal(i));
            let all: Vec<_> = [Some(first), second].into_iter().flatten().map(goal).collect();
            self.brings(who, &all);
            busy = true;
        }
        if !busy && self.all_home() && self.state == State::Setting {
            self.begins();
        }
    }

    fn brings(&mut self, who: usize, all: &[(usize, P)]) {
        let take = |&(i, _): &(usize, P)| (self.t.pieces[i].at, Act::Take(i));
        let put = |&(i, to): &(usize, P)| (to, Act::Put(i, to));
        let ways: Vec<_> = all.iter().map(take).chain(all.iter().map(put)).collect();
        let many = all.len();
        let man = &mut self.men[who];
        let last = man.list.drain(..).last();
        man.stops();
        for (k, (at, act)) in ways.into_iter().enumerate() {
            man.list.push_back(Errand::Reach(at, many == 2 && k % 2 == 1, vec![act]));
        }
        // And then to where they were going, or back to their seat.
        man.list.extend(last);
    }
}
