//! The door of program.wit, carried by hand. The engine adds this file to every program as
//! src/abi.rs; a program says `mod abi;` and ends with `program!(its_function);`.
#![allow(dead_code)]
use std::cell::RefCell;

/** What a program may know. The same input gives the same answer, always. */
pub struct Input {
    pub seed: u32,
    /** Sixtieths of a second since the world began. */
    pub tick: u32,
    params: Vec<(String, f32)>,
    pub text: String,
}
impl Input {
    /** A setting by the name its contract gives it. */
    pub fn param(&self, name: &str) -> f32 {
        self.params.iter().find(|p| p.0 == name).map_or(0.0, |p| p.1)
    }
    pub fn seconds(&self) -> f32 {
        self.tick as f32 / 60.0
    }
}

/** What a film and its timetable say, read from rows of names with tabs between them and a value at
 * the end (`shots`, `strike`, `seconds`, `2`). Things stay in the order they were first named in,
 * and what is said again holds. */
#[derive(Default)]
pub struct Table {
    pub value: String,
    pub all: Vec<(String, Table)>,
}
static NONE: Table = Table { value: String::new(), all: Vec::new() };
impl Table {
    pub fn read(rows: &str) -> Table {
        let mut root = Table::default();
        for row in rows.lines() {
            let Some((path, value)) = row.rsplit_once('\t') else { continue };
            let mut on = &mut root;
            for name in path.split('\t') {
                let i = on.all.iter().position(|a| a.0 == name).unwrap_or(on.all.len());
                if i == on.all.len() {
                    on.all.push((name.to_string(), Table::default()));
                }
                on = &mut on.all[i].1;
            }
            on.value = value.to_string();
        }
        root
    }
    /** What lies under these names, one after the other; something empty if nothing does. */
    pub fn at(&self, path: &[&str]) -> &Table {
        path.iter().fold(self, |on, name| on.all.iter().find(|a| a.0 == *name).map_or(&NONE, |a| &a.1))
    }
    pub fn is(&self) -> bool {
        !self.value.is_empty() || !self.all.is_empty()
    }
    pub fn num(&self, name: &str) -> Option<f64> {
        self.at(&[name]).value.parse().ok()
    }
    /** A point: numbers with spaces between them. */
    pub fn nums(&self, name: &str) -> Vec<f64> {
        self.at(&[name]).value.split(' ').filter_map(|v| v.parse().ok()).collect()
    }
}

/** What a cut program adds to a film's timetable. */
#[derive(Default)]
pub struct Cut {
    /** Rows as Table reads them. */
    pub rows: String,
    /** What goes on through the film: a number for each of these names, 60 times a second. */
    pub names: Vec<String>,
    pub track: Vec<f32>,
}
impl Cut {
    pub fn row(&mut self, path: &[&str], value: impl ToString) {
        let clean = |v: &str| v.split_whitespace().collect::<Vec<_>>().join(" ");
        for name in path {
            self.rows += &(clean(name) + "\t");
        }
        self.rows += &(clean(&value.to_string()) + "\n");
    }
}

/** One shape: 8 numbers for each corner (place, normal, uv), 3 corners for each face. */
#[derive(Default, Clone)]
pub struct Part {
    pub name: u32,
    pub material: u32,
    pub corners: Vec<f32>,
    pub faces: Vec<u32>,
}

/** One part put somewhere; `turn` is a quaternion (x, y, z, w). */
#[derive(Clone, Copy)]
pub struct Placed {
    pub part: u32,
    pub material: u32,
    pub place: [f32; 3],
    pub turn: [f32; 4],
    pub size: f32,
    pub seed: f32,
}

/** One text over the picture, as program.wit has it: lengths are shares of the picture. */
#[derive(Clone)]
pub struct Said {
    pub text: String,
    /** Who says it, for those who cannot see the colour. */
    pub by: String,
    pub place: [f32; 2],
    /** Which point of the text lies there: 0.5, 1 is the middle of its foot. */
    pub anchor: [f32; 2],
    pub size: f32,
    pub wide: f32,
    pub color: [f32; 4],
    pub shade: f32,
    pub weight: f32,
    pub lean: f32,
    pub spacing: f32,
    pub face: f32,
}
impl Default for Said {
    fn default() -> Self {
        let (text, by) = (String::new(), String::new());
        let (place, anchor, color) = ([0.5; 2], [0.5; 2], [1.0; 4]);
        Said { text, by, place, anchor, size: 0.06, wide: 0.84, color, shade: 1.0, weight: 400.0, lean: 0.0, spacing: 0.0, face: 0.0 }
    }
}

/** What a draw program draws: strokes, each its number (program.wit has them) and then its own
 * numbers, and the texts they name by where they stand in the list. */
#[derive(Default)]
pub struct Drawing {
    pub strokes: Vec<f32>,
    pub texts: Vec<String>,
}

pub enum Answer {
    Parts(Vec<Part>),
    Places(Vec<Placed>),
    Wrong(String),
    /** A gate's: a line for each thing it finds wrong with a run, none when it passes. */
    Found(Vec<String>),
    Says(Vec<Said>),
    Cuts(Cut),
    Draws(Drawing),
}
impl From<Drawing> for Answer {
    fn from(v: Drawing) -> Self {
        Answer::Draws(v)
    }
}
impl From<Cut> for Answer {
    fn from(v: Cut) -> Self {
        Answer::Cuts(v)
    }
}
impl From<Vec<Said>> for Answer {
    fn from(v: Vec<Said>) -> Self {
        Answer::Says(v)
    }
}
impl From<Vec<String>> for Answer {
    fn from(v: Vec<String>) -> Self {
        Answer::Found(v)
    }
}
impl From<Vec<Part>> for Answer {
    fn from(v: Vec<Part>) -> Self {
        Answer::Parts(v)
    }
}
impl From<Vec<Placed>> for Answer {
    fn from(v: Vec<Placed>) -> Self {
        Answer::Places(v)
    }
}
impl<T: Into<Answer>> From<Result<T, String>> for Answer {
    fn from(v: Result<T, String>) -> Self {
        v.map_or_else(Answer::Wrong, Into::into)
    }
}

#[derive(Default)]
struct Door {
    input: Vec<u8>,
    parts: Vec<Part>,
    places: Vec<f32>,
    says: Vec<Said>,
    names: String,
    wrong: String,
    /** What the engine reads: 0 parts, 1 places, 2 what broke, 3 what a gate found, 4 texts,
     * 5 a cut, 6 a drawing; then where they are. */
    head: Vec<u32>,
}
thread_local!(static DOOR: RefCell<Door> = RefCell::new(Door::default()));

fn say(wrong: String) -> *const u32 {
    DOOR.with_borrow_mut(|d| {
        d.wrong = wrong;
        d.head = vec![2, d.wrong.as_ptr() as u32, d.wrong.len() as u32];
        d.head.as_ptr()
    })
}

/** Room for an input of `len` bytes. */
#[no_mangle]
pub extern "C" fn door(len: usize) -> *mut u8 {
    std::panic::set_hook(Box::new(|p| {
        say(p.to_string());
    }));
    DOOR.with_borrow_mut(|d| {
        d.input = vec![0; len];
        d.input.as_mut_ptr()
    })
}
/** What it said last: after a panic, why. */
#[no_mangle]
pub extern "C" fn why() -> *const u32 {
    DOOR.with_borrow(|d| d.head.as_ptr())
}

/** Lines of `name number`, an empty line, then the text. */
fn read(bytes: &[u8]) -> Input {
    let all = String::from_utf8_lossy(bytes);
    let (head, text) = all.split_once("\n\n").unwrap_or((&all, ""));
    let mut input = Input { seed: 0, tick: 0, params: Vec::new(), text: text.to_string() };
    for (name, value) in head.lines().filter_map(|l| l.split_once(' ')) {
        match name {
            "seed" => input.seed = value.parse().unwrap_or(0),
            "tick" => input.tick = value.parse().unwrap_or(0),
            _ => input.params.push((name.to_string(), value.parse().unwrap_or(0.0))),
        }
    }
    input
}

pub fn answer<T: Into<Answer>>(run: fn(&Input) -> T) -> *const u32 {
    let input = DOOR.with_borrow(|d| read(&d.input));
    let given = run(&input).into();
    DOOR.with_borrow_mut(|d| match given {
        Answer::Parts(parts) => {
            d.parts = parts;
            d.head = vec![0, d.parts.len() as u32];
            for p in &d.parts {
                d.head.extend([p.name, p.material]);
                d.head.extend([p.corners.as_ptr() as u32, p.corners.len() as u32]);
                d.head.extend([p.faces.as_ptr() as u32, p.faces.len() as u32]);
            }
        }
        Answer::Places(places) => {
            d.places.clear();
            for p in &places {
                d.places.extend([p.part as f32, p.material as f32]);
                d.places.extend(p.place.iter().chain(&p.turn));
                d.places.extend([p.size, p.seed, 0.0]);
            }
            d.head = vec![1, places.len() as u32, d.places.as_ptr() as u32];
        }
        Answer::Wrong(why) => {
            d.wrong = why;
            d.head = vec![2, d.wrong.as_ptr() as u32, d.wrong.len() as u32];
        }
        Answer::Found(all) => {
            d.wrong = all.join("\n");
            d.head = vec![3, d.wrong.as_ptr() as u32, d.wrong.len() as u32];
        }
        Answer::Cuts(cut) => {
            (d.wrong, d.names, d.places) = (cut.rows, cut.names.join("\t"), cut.track);
            d.head = vec![5, d.wrong.as_ptr() as u32, d.wrong.len() as u32];
            d.head.extend([d.names.as_ptr() as u32, d.names.len() as u32]);
            d.head.extend([d.places.as_ptr() as u32, d.places.len() as u32]);
        }
        Answer::Draws(drawing) => {
            (d.places, d.names) = (drawing.strokes, drawing.texts.join("\n"));
            d.head = vec![6, d.places.len() as u32, d.places.as_ptr() as u32];
            d.head.extend([d.names.as_ptr() as u32, d.names.len() as u32]);
        }
        Answer::Says(says) => {
            d.says = says;
            d.places.clear();
            for s in &d.says {
                d.places.extend(s.place.iter().chain(&s.anchor));
                d.places.extend([s.size, s.wide]);
                d.places.extend(s.color);
                d.places.extend([s.shade, s.weight, s.lean, s.spacing, s.face]);
            }
            d.head = vec![4, d.says.len() as u32, d.places.as_ptr() as u32];
            for s in &d.says {
                d.head.extend([s.text.as_ptr() as u32, s.text.len() as u32, s.by.as_ptr() as u32, s.by.len() as u32]);
            }
        }
    });
    why()
}

/** Makes a function of the program its one way in. */
#[macro_export]
macro_rules! program {
    ($run:path) => {
        #[no_mangle]
        pub extern "C" fn run(_len: usize) -> *const u32 {
            $crate::abi::answer($run)
        }
    };
}
