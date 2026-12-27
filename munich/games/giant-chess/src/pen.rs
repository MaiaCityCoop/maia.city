// What the module asks of the city, written as the door wants it: which request, how many numbers
// follow, the numbers. The numbers of all words are their places in munich/modules/door/contract.ts.
#![allow(dead_code)]

pub mod stuff {
    pub const SLABS: usize = 6;
    pub const GRANITE: usize = 7;
    pub const OAK: usize = 12;
    pub const PAINT: usize = 24;
    pub const LACQUER: usize = 25;
    pub const STEEL: usize = 26;
    pub const CHALK: usize = 32;
}
pub mod clip {
    pub const STAND: usize = 0;
    pub const WALK: usize = 1;
    pub const SIT: usize = 3;
    pub const THINK: usize = 4;
    pub const TALK: usize = 6;
    pub const CHEER: usize = 12;
    pub const SHAKE: usize = 13;
    pub const REACH: usize = 17;
}
pub mod noise {
    pub const WOOD: usize = 5;
    pub const STONE: usize = 6;
    pub const CLAP: usize = 13;
    pub const SIGH: usize = 12;
}
pub mod kind {
    pub const BOX: usize = 0;
    pub const CYLINDER: usize = 1;
    pub const RING: usize = 3;
    pub const LATHE: usize = 4;
}

/** One piece of a shape: sizes, place and turn; `list` for what is turned. */
#[derive(Clone)]
pub struct Part {
    pub kind: usize,
    pub stuff: usize,
    pub ink: i32,
    pub round: f64,
    pub size: [f64; 3],
    pub at: [f64; 3],
    pub turn: [f64; 3],
    pub list: Vec<f64>,
}
impl Part {
    pub fn new(kind: usize, stuff: usize, ink: i32, size: [f64; 3], at: [f64; 3]) -> Part {
        Part { kind, stuff, ink, round: 0.0, size, at, turn: [0.0; 3], list: Vec::new() }
    }
    pub fn round(mut self, r: f64) -> Part {
        self.round = r;
        self
    }
    pub fn turn(mut self, yaw: f64, pitch: f64, roll: f64) -> Part {
        self.turn = [yaw, pitch, roll];
        self
    }
}

#[derive(Default)]
pub struct Pen {
    pub out: Vec<f64>,
}
impl Pen {
    fn ask(&mut self, what: u8, numbers: &[f64]) {
        self.out.extend([what as f64, numbers.len() as f64]);
        self.out.extend_from_slice(numbers);
    }
    fn letters(&mut self, what: u8, first: f64, text: &str) {
        let mut all = vec![first];
        all.extend(text.chars().take(80).map(|c| c as u32 as f64));
        self.ask(what, &all);
    }

    pub fn shape(&mut self, id: usize, parts: &[Part]) {
        let mut n = vec![id as f64, parts.len() as f64];
        for p in parts {
            n.extend([p.kind as f64, p.stuff as f64, p.ink as f64, p.round]);
            n.extend(p.size.iter().chain(&p.at).chain(&p.turn));
            n.push(p.list.len() as f64);
            n.extend_from_slice(&p.list);
        }
        self.ask(1, &n);
    }
    pub fn mesh(&mut self, id: usize, stuff: usize, ink: i32, at: &[[f64; 3]], of: &[[u16; 3]]) {
        let mut n = vec![id as f64, stuff as f64, ink as f64, at.len() as f64, of.len() as f64];
        n.extend(at.iter().flatten());
        n.extend(of.iter().flatten().map(|&i| i as f64));
        self.ask(2, &n);
    }
    pub fn thing(&mut self, id: usize, shape: usize) {
        self.ask(3, &[id as f64, shape as f64, -1.0]);
    }
    /** `turn` is yaw, pitch and roll. */
    pub fn place(&mut self, id: usize, at: [f64; 3], turn: [f64; 3]) {
        self.ask(4, &[id as f64, at[0], at[1], at[2], turn[0], turn[1], turn[2], 1.0]);
    }
    pub fn gone(&mut self, id: usize) {
        self.ask(5, &[id as f64]);
    }
    pub fn person(&mut self, id: i32, looks: i32, inks: [i32; 3]) {
        let [a, b, c] = inks.map(|i| i as f64);
        self.ask(6, &[id as f64, looks as f64, a, b, c]);
    }
    pub fn stand(&mut self, id: i32, at: [f64; 3], yaw: f64) {
        self.ask(7, &[id as f64, at[0], at[1], at[2], yaw]);
    }
    pub fn act(&mut self, id: i32, clip: usize, speed: f64) {
        self.ask(8, &[id as f64, clip as f64, speed]);
    }
    pub fn hold(&mut self, id: usize, who: i32, left: bool, at: [f64; 3], turn: [f64; 3]) {
        let hand = f64::from(u8::from(left));
        let [x, y, z] = at;
        self.ask(10, &[id as f64, who as f64, hand, x, y, z, turn[0], turn[1], turn[2]]);
    }
    pub fn sound(&mut self, what: usize, at: [f64; 3], loud: f64, pitch: f64) {
        self.ask(11, &[what as f64, at[0], at[1], at[2], loud, pitch]);
    }
    pub fn score(&mut self, ours: u32, theirs: u32) {
        self.ask(12, &[ours as f64, theirs as f64]);
    }
    pub fn say(&mut self, seconds: f64, text: &str) {
        self.letters(13, seconds, text);
    }
    pub fn offer(&mut self, text: &str) {
        self.letters(14, 1.0, text);
    }
    pub fn bind(&mut self, x: f64, z: f64, yaw: f64) {
        self.ask(15, &[1.0, x, z, yaw]);
    }
    pub fn free(&mut self) {
        self.ask(16, &[1.0]);
    }
    pub fn line(&mut self, row: usize, text: &str) {
        self.letters(20, row as f64, text);
    }
    pub fn gift(&mut self) {
        self.ask(21, &[1.0]);
    }
    pub fn solid(&mut self, person: bool, id: f64, r: f64, tall: f64) {
        self.ask(22, &[f64::from(u8::from(person)), id, r, tall]);
    }
}
