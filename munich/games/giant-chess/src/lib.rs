// Giant chess on the bank of the Isar: a module of the city, written in Rust and compiled to one
// .wasm file without anything else in it. `bun munich/modules/keep.ts giant-chess` compiles it.
// This page is the door itself: numbers in, numbers out, as munich/modules/door/contract.ts says.
mod board;
mod company;
mod errands;
mod game;
mod ground;
mod hands;
mod look;
mod men;
mod pen;
mod play;
mod proof;
mod search;
mod table;
mod talk;
mod turn;

use pen::Pen;
use play::{Play, Visitor};

use std::cell::UnsafeCell;

/** Something that is made when it is first asked for. There is one thread, and nobody comes in
 * twice at a time. */
pub struct Once<T>(UnsafeCell<Option<T>>);
unsafe impl<T> Sync for Once<T> {}
pub const fn once<T>() -> Once<T> {
    Once(UnsafeCell::new(None))
}
impl<T> Once<T> {
    #[allow(clippy::mut_from_ref)]
    pub fn with(&self, make: impl FnOnce() -> T) -> &mut T {
        unsafe { (*self.0.get()).get_or_insert_with(make) }
    }
}

pub static IN: Once<Vec<f64>> = once();

#[no_mangle]
pub extern "C" fn city_abi() -> i32 {
    1
}
#[no_mangle]
pub extern "C" fn city_in(count: i32) -> *mut f64 {
    let list = IN.with(Vec::new);
    list.clear();
    list.resize(count as usize, 0.0);
    list.as_mut_ptr()
}

static PLAY: Once<Play> = once();
/** The answer lies still until the next question. */
static OUT: Once<Vec<f64>> = once();
/** Numbers before a player's own, and of each player: munich/modules/door/contract.ts. */
const STEP: usize = 2;
const PLAYER: usize = 15;

pub fn now() -> &'static mut Play {
    PLAY.with(|| {
        let start = IN.with(Vec::new);
        let seed = start.get(1).copied().unwrap_or(1.0) as u64;
        Play::new(Pen::default(), seed.wrapping_mul(0x9e37_79b9_7f4a_7c15))
    })
}
fn answer() -> i32 {
    let out = OUT.with(Vec::new);
    out.clear();
    out.append(&mut now().t.pen.out);
    out.len() as i32
}

#[no_mangle]
pub extern "C" fn city_out() -> *const f64 {
    OUT.with(Vec::new).as_ptr()
}
#[no_mangle]
pub extern "C" fn city_start(_count: i32) -> i32 {
    now();
    answer()
}
#[no_mangle]
pub extern "C" fn city_step(count: i32) -> i32 {
    let told = IN.with(Vec::new);
    let one =
        told.get(STEP..STEP + PLAYER).filter(|_| count as usize >= STEP + PLAYER && told[1] > 0.0);
    let visitor = one.map(|n| Visitor {
        plays: n[1] > 0.5,
        at: (n[2], n[4]),
        y: n[3],
        yaw: n[5],
        pitch: n[6],
        side: n[8],
        key: n[10] >= 1.0,
        eye: n[11],
        points: (n[12] > 0.5).then_some((n[13], n[14])),
    });
    now().step(visitor, 1.0 / 30.0);
    answer()
}
