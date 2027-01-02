//! One shape on the GPU, in each of its levels (level.rs), and how it is drawn.
use crate::level::{self, Draw, Levels};
use crate::shape;
use crate::tools::{buffer, Sides};

pub const FLOOR: f32 = 120.0;

pub struct Shape {
    /** For each level its corners and its faces. */
    levels: Vec<[wgpu::Buffer; 2]>,
    pub cut: Levels,
    /** It has an edge past which one sees its other side. */
    pub open: bool,
    pub reach: f32,
}

impl Shape {
    pub fn sides(&self) -> Sides {
        if self.open {
            Sides::Both
        } else {
            Sides::Outside
        }
    }
    /** Its memory is free at once, and not when the browser gets round to it. */
    pub fn end(self) {
        self.levels.iter().flatten().for_each(wgpu::Buffer::destroy);
    }
}

/** Corners and faces of each level, the finest first. */
pub fn shape(device: &wgpu::Device, given: &[(Vec<f32>, Vec<u32>)]) -> Result<Shape, String> {
    let mut reach = 0f32;
    for (corners, faces) in given {
        reach = reach.max(shape::reach(corners, faces)?);
    }
    if given.is_empty() {
        return Err("a shape has one level or more".into());
    }
    let turned = given.iter().map(|(corners, faces)| shape::turned(corners, faces));
    let (faces, open): (Vec<_>, Vec<_>) = turned.unzip();
    let mut all: Vec<_> = given.iter().map(|(corners, _)| &corners[..]).zip(faces).collect();
    let cut = level::cut(&mut all);
    let held = |(corners, faces): &(&[f32], Vec<u32>)| {
        [
            buffer(device, bytemuck::cast_slice(corners), wgpu::BufferUsages::VERTEX),
            buffer(device, bytemuck::cast_slice(faces), wgpu::BufferUsages::INDEX),
        ]
    };
    Ok(Shape {
        levels: all.iter().map(held).collect(),
        cut,
        open: open.contains(&true),
        reach,
    })
}
pub fn floor(device: &wgpu::Device) -> Shape {
    let at = |x: f32, z: f32| [x * FLOOR, 0.0, z * FLOOR, 0.0, 1.0, 0.0, x * FLOOR, z * FLOOR];
    let corners = [at(-1.0, -1.0), at(-1.0, 1.0), at(1.0, 1.0), at(1.0, -1.0)].concat();
    shape(device, &[(corners, vec![0, 1, 2, 0, 2, 3])]).expect("the kernel's own floor")
}

/** Draws what was chosen, level by level; answers how many triangles that were. */
pub fn put(pass: &mut wgpu::RenderPass, shape: &Shape, draws: &[Draw]) -> u32 {
    for of in draws.chunk_by(|a, b| a.level == b.level) {
        let [corners, faces] = &shape.levels[of[0].level];
        pass.set_vertex_buffer(0, corners.slice(..));
        pass.set_index_buffer(faces.slice(..), wgpu::IndexFormat::Uint32);
        for draw in of {
            pass.draw_indexed(draw.faces.clone(), 0, draw.copies.clone());
        }
    }
    draws.iter().map(|d| (d.faces.len() / 3 * d.copies.len()) as u32).sum()
}
