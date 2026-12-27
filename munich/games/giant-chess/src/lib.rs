// Giant chess on the bank of the Isar: a module of the city, written in Rust and compiled to one
// .wasm file without anything else in it. `bun munich/modules/keep.ts giant-chess` compiles it.
// This page is the door itself: numbers in, numbers out, as munich/modules/door/contract.ts says.
mod board;
mod game;
mod proof;
mod search;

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
