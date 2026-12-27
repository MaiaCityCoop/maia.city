// Where things are on the bank: the board, the edge where taken pieces stand, the ways people take
// between the pieces, and the turns of hands. x to the right, z to whoever plays white.
use std::cmp::Reverse;
use std::collections::BinaryHeap;

#[link(wasm_import_module = "city")]
extern "C" {
    fn floor(x: f64, z: f64) -> f64;
    fn solid(x: f64, z: f64) -> f64;
}
/** How high the bank is somewhere in the place. */
pub fn land(x: f64, z: f64) -> f64 {
    unsafe { floor(x, z) }
}

/** Metres of a square; the slabs are level, and their top lies so high over the middle of the bank. */
pub const SQUARE: f64 = 0.475;
pub const TOP: f64 = 0.075;
/** Half the board with its frame. */
pub const RIM: f64 = SQUARE * 4.0 + 0.1;
pub const CHEST: P = (3.35, -2.95);
pub const CHEST_TURN: f64 = 0.35;
pub const BENCH: P = (4.75, 0.7);
pub type P = (f64, f64);

pub fn far(a: P, b: P) -> f64 {
    (a.0 - b.0).hypot(a.1 - b.1)
}
/** The middle of a square of the 16 by 8 board. */
pub fn middle(square: u8) -> P {
    let (file, rank) = ((square & 7) as f64, (square >> 4) as f64);
    ((file - 3.5) * SQUARE, (3.5 - rank) * SQUARE)
}
/** Where the taken pieces of one side stand, one after the other. */
pub fn edge(black: bool, i: usize) -> P {
    let x = RIM + 0.33 + (i / 8) as f64 * 0.42;
    (if black { x } else { -x }, (3.5 - (i % 8) as f64) * 0.46)
}
/** Where the piece of this number stands on the lid of the chest. */
pub fn lid(i: usize) -> P {
    let along = [-0.4, -0.12, 0.16, 0.44][i % 4];
    let (s, c) = CHEST_TURN.sin_cos();
    (CHEST.0 + along * c - 0.12 * s, CHEST.1 + along * s + 0.12 * c)
}
/** What a foot or a piece stands on: the slabs, the chest, or the bank. */
pub fn under(p: P) -> f64 {
    if far(p, CHEST) < 0.56 {
        return land(CHEST.0, CHEST.1) + 0.62;
    }
    if p.0.abs() < RIM && p.1.abs() < RIM {
        TOP
    } else {
        land(p.0, p.1)
    }
}

/** The way to look from one point to another: 0 to the back, clockwise. */
pub fn towards(a: P, b: P) -> f64 {
    (b.0 - a.0).atan2(a.1 - b.1)
}
pub fn swing(from: f64, to: f64) -> f64 {
    let d = to - from;
    d.sin().atan2(d.cos())
}

pub type M = [[f64; 3]; 3];
pub type V = [f64; 3];
fn cross(a: V, b: V) -> V {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn unit(v: V) -> V {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    v.map(|n| n / l)
}
/** How a hand of the city lies when what it would hold runs along `bar`: engine/play/boats/crew. */
pub fn hand(bar: V) -> M {
    let u = unit(bar);
    let k = 0.22 * u[1] + u[2];
    let b = unit([-k * u[0], 0.22 - k * u[1], 1.0 - k * u[2]]);
    let a = cross(b, u);
    [[a[0], b[0], u[0]], [a[1], b[1], u[1]], [a[2], b[2], u[2]]]
}
/** The same way back: a direction of the body as the hand sees it. */
pub fn within(h: &M, v: V) -> V {
    [0, 1, 2].map(|c| h[0][c] * v[0] + h[1][c] * v[1] + h[2][c] * v[2])
}
/** Yaw, pitch and roll of something upright in this hand, turned by `yaw` against the body. */
pub fn upright(h: &M, yaw: f64) -> V {
    let (c, d) = ((-yaw).cos(), (-yaw).sin());
    let cols = [within(h, [c, 0.0, -d]), within(h, [0.0, 1.0, 0.0]), within(h, [d, 0.0, c])];
    let m = |r: usize, k: usize| cols[k][r];
    [-m(0, 2).atan2(m(2, 2)), (-m(1, 2)).clamp(-1.0, 1.0).asin(), -m(1, 0).atan2(m(1, 1))]
}

/** Half a square: the ways run along the squares' middles and along the lines between them. */
const CELL: f64 = SQUARE / 2.0;
const HALF: i32 = 25;
const SIDE: usize = (HALF * 2 + 1) as usize;
fn at(i: usize) -> P {
    (((i % SIDE) as i32 - HALF) as f64 * CELL, ((i / SIDE) as i32 - HALF) as f64 * CELL)
}
fn cell(p: P) -> usize {
    let n = |v: f64| ((v / CELL).round() as i32).clamp(-HALF, HALF) + HALF;
    n(p.1) as usize * SIDE + n(p.0) as usize
}

/** What is in the way: each with how much room it takes. */
pub struct Ways {
    fixed: Vec<bool>,
}
impl Ways {
    pub fn new() -> Ways {
        let stands = |p: P| {
            let near = |d: f64| unsafe { solid(p.0 + d, p.1) > 0.3 || solid(p.0, p.1 + d) > 0.3 };
            let bench = (p.0 - BENCH.0).abs() < 0.5 && (p.1 - BENCH.1).abs() < 1.2;
            let chest = (p.0 - CHEST.0).abs() < 0.75 && (p.1 - CHEST.1).abs() < 0.52;
            let ours = far(p, BENCH) < 1.6 || far(p, CHEST) < 1.4;
            !ours && (near(0.12) || near(-0.12)) || bench || chest
        };
        Ways { fixed: (0..SIDE * SIDE).map(|i| stands(at(i))).collect() }
    }

    /** Metres from a point to the skin of the nearest thing in the way. */
    pub fn room(&self, p: P, all: &[(P, f64)]) -> f64 {
        let free = all.iter().fold(9.0, |m: f64, &(q, r)| m.min(far(p, q) - r));
        if self.fixed[cell(p)] {
            free.min(0.0)
        } else {
            free
        }
    }

    /** The cheapest way to a place that is `good`, round what stands about: good says how bad it
     * is to stop there, or None. Squeezing through between two pieces is possible, but dear. */
    pub fn find(&self, from: P, all: &[(P, f64)], good: impl Fn(P, f64) -> Option<f64>) -> Vec<P> {
        let rooms: Vec<f64> = (0..SIDE * SIDE).map(|i| self.room(at(i), all)).collect();
        let dear = |i: usize| match rooms[i] {
            r if r < 0.15 => 60.0 + (0.15 - r) * 600.0,
            r if r < 0.32 => 1.0 + (0.32 - r) * 40.0,
            _ => 1.0,
        };
        let mut cost = vec![u32::MAX; SIDE * SIDE];
        let mut back = vec![usize::MAX; SIDE * SIDE];
        let mut open = BinaryHeap::new();
        let first = cell(from);
        cost[first] = 0;
        open.push(Reverse((0u32, first)));
        let (mut best, mut end) = (f64::MAX, first);
        while let Some(Reverse((c, i))) = open.pop() {
            if c > cost[i] {
                continue;
            }
            if c as f64 / 1000.0 >= best {
                break;
            }
            if let Some(more) = good(at(i), rooms[i]) {
                if c as f64 / 1000.0 + more < best {
                    (best, end) = (c as f64 / 1000.0 + more, i);
                }
            }
            let (x, z) = ((i % SIDE) as i32, (i / SIDE) as i32);
            for (dx, dz) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)] {
                let (nx, nz) = (x + dx, z + dz);
                if nx < 0 || nz < 0 || nx >= SIDE as i32 || nz >= SIDE as i32 {
                    continue;
                }
                let k = nz as usize * SIDE + nx as usize;
                let long = if dx * dz == 0 { CELL } else { CELL * std::f64::consts::SQRT_2 };
                let to = c + (long * (dear(i) + dear(k)) * 500.0) as u32;
                if to < cost[k] {
                    cost[k] = to;
                    back[k] = i;
                    open.push(Reverse((to, k)));
                }
            }
        }
        let mut way = vec![at(end)];
        while end != first {
            end = back[end];
            way.push(at(end));
        }
        way.pop();
        way.reverse();
        way
    }
}
