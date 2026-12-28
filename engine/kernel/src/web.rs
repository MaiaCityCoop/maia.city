//! The kernel's door to JavaScript.
use crate::gpu;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Kernel(gpu::Gpu);

#[wasm_bindgen]
impl Kernel {
    /** On a canvas; fails where the browser has no WebGPU. */
    pub async fn open(canvas: web_sys::HtmlCanvasElement) -> Result<Kernel, String> {
        // A kernel that breaks says why, as the error JavaScript catches, and not only that it did.
        std::panic::set_hook(Box::new(|why| wasm_bindgen::throw_str(&why.to_string())));
        gpu::Gpu::open(canvas).await.map(Kernel)
    }
    /** A shape under a number: 8 numbers for each corner (place, normal, uv), 3 corners a face. */
    pub fn part(&mut self, id: u32, corners: &[f32], faces: &[u32]) -> Result<(), String> {
        self.0.part(id, corners, faces)
    }
    /** A surface under a number, with its settings by name. */
    pub fn material(&mut self, id: u32, wgsl: &str, names: Vec<String>, values: &[f32]) -> Result<(), String> {
        self.0.material(id, wgsl, &names, values)
    }
    /** The sun's direction and strength, warmth 0 to 1, the sky's strength, the floor's material. */
    pub fn light(&mut self, height: f32, turn: f32, strength: f32, warmth: f32, sky: f32, floor: u32) {
        self.0.light = gpu::Light {
            height,
            turn,
            strength,
            warmth,
            sky,
            floor,
        };
    }
    /** One picture. camera: eye, look, field of view in degrees, brightness 0 to 1. places: 12
     * numbers each (part, material, place, turn, size, seed, 0). */
    pub fn draw(&mut self, width: u32, height: u32, camera: &[f32], places: &[f32]) -> Result<(), String> {
        self.0.draw([width, height], camera, places)
    }
}
