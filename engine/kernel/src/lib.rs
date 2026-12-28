//! The engine's kernel: the only code that talks to the GPU, on wgpu and nothing between. It draws
//! parts (shapes) with materials (surfaces) at places, under one sun and a plain sky, and checks
//! all three, because they come from programs it does not trust. It knows no network, no account
//! and no chess.
#[cfg(target_arch = "wasm32")]
mod gpu;
pub mod shader;
pub mod shape;
#[cfg(target_arch = "wasm32")]
mod web;
