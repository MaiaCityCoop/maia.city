//! The engine's kernel: the only code that talks to the GPU, on wgpu and nothing between. It draws
//! parts (shapes) with materials (surfaces) at places in a look (light and passes), and checks all
//! of them, because they come from programs it does not trust. It knows no network, no account
//! and no chess.
#[cfg(target_arch = "wasm32")]
mod facts;
#[cfg(target_arch = "wasm32")]
mod gpu;
pub mod grain;
#[cfg(target_arch = "wasm32")]
mod lasting;
pub mod level;
pub mod lit;
#[cfg(target_arch = "wasm32")]
mod look;
pub mod shader;
pub mod shape;
#[cfg(target_arch = "wasm32")]
mod solid;
pub mod still;
#[cfg(target_arch = "wasm32")]
mod sun;
#[cfg(target_arch = "wasm32")]
mod time;
#[cfg(target_arch = "wasm32")]
mod tools;
#[cfg(target_arch = "wasm32")]
mod web;
pub mod world;
