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
        self.0.light = crate::world::Light {
            height,
            turn,
            strength,
            warmth,
            sky,
            floor,
        };
    }
    /** How light falls and what is made of the picture (wgsl/light.wgsl, wgsl/at.wgsl). Each pass has a
     * size (its share of the picture's) and the level from which it is drawn. No light: the
     * kernel's own plain look. */
    pub fn look(
        &mut self,
        light: &str,
        names: Vec<String>,
        values: &[f32],
        passes: Vec<String>,
        scales: &[f32],
        levels: &[u32],
    ) -> Result<(), String> {
        self.0.look(crate::look::Given {
            light: light.to_string(),
            names,
            values: values.to_vec(),
            passes,
            scales: scales.to_vec(),
            levels: levels.to_vec(),
        })
    }
    /** The same look with other settings, in the order of their names: cheap enough for each picture. */
    pub fn tune(&mut self, values: &[f32]) -> Result<(), String> {
        self.0.tune(values)
    }
    /** Room for a look's photographs, all of one size; a pass reads them by picture(). */
    pub fn pictures(&mut self, width: u32, height: u32, many: u32) -> Result<(), String> {
        self.0.pictures([width, height], many)
    }
    /** One of them, halved so many times, down to one pixel. */
    pub fn picture(&mut self, which: u32, halved: u32, canvas: web_sys::OffscreenCanvas) -> Result<(), String> {
        self.0.picture(which, halved, canvas)
    }
    /** One picture. camera: eye, look, field of view in degrees, brightness 0 to 1, the world's
     * second. places: 12 numbers each (part, material, place, turn, size, seed, 0). level: which of the look's passes. */
    pub fn draw(&mut self, width: u32, height: u32, camera: &[f32], places: &[f32], level: u32) -> Result<(), String> {
        self.0.draw([width, height], camera, places, level)
    }
    /** The milliseconds of each pass of a picture not long ago; empty where the browser does not say. */
    pub fn times(&self) -> Vec<f32> {
        self.0.times()
    }
    /** Calls back once the GPU has done everything it was given. */
    pub fn finished(&self, done: js_sys::Function) {
        // wgpu wants a callback that could go to another thread, which a page's function cannot.
        let (tell, told) = futures_channel::oneshot::channel();
        self.0.finished(move || {
            let _ = tell.send(());
        });
        wasm_bindgen_futures::spawn_local(async move {
            if told.await.is_ok() {
                // What the page does with it is the page's own affair.
                let _ = done.call0(&JsValue::NULL);
            }
        });
    }
}
