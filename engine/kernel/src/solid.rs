//! One shape on the GPU, and how it is drawn.
use crate::shape::{self, Copy1, Piece};
use crate::tools::{buffer, Sides};
use crate::world::Sight;

pub const FLOOR: f32 = 120.0;

pub struct Shape {
    corners: wgpu::Buffer,
    faces: wgpu::Buffer,
    pub count: u32,
    /** It has an edge past which one sees its other side. */
    pub open: bool,
    pub pieces: Vec<Piece>,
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
        self.corners.destroy();
        self.faces.destroy();
    }
}

pub fn shape(device: &wgpu::Device, corners: &[f32], faces: &[u32]) -> Result<Shape, String> {
    let reach = shape::reach(corners, faces)?;
    let (faces, open) = shape::turned(corners, faces);
    Ok(Shape {
        reach,
        pieces: shape::pieces(corners, &faces),
        corners: buffer(device, bytemuck::cast_slice(corners), wgpu::BufferUsages::VERTEX),
        faces: buffer(device, bytemuck::cast_slice(&faces), wgpu::BufferUsages::INDEX),
        count: faces.len() as u32,
        open,
    })
}
pub fn floor(device: &wgpu::Device) -> Shape {
    let at = |x: f32, z: f32| [x * FLOOR, 0.0, z * FLOOR, 0.0, 1.0, 0.0, x * FLOOR, z * FLOOR];
    let corners = [at(-1.0, -1.0), at(-1.0, 1.0), at(1.0, 1.0), at(1.0, -1.0)].concat();
    shape(device, &corners, &[0, 1, 2, 0, 2, 3]).expect("the kernel's own floor")
}

fn hold(pass: &mut wgpu::RenderPass, shape: &Shape) {
    pass.set_vertex_buffer(0, shape.corners.slice(..));
    pass.set_index_buffer(shape.faces.slice(..), wgpu::IndexFormat::Uint32);
}
pub fn put(pass: &mut wgpu::RenderPass, shape: &Shape, run: std::ops::Range<usize>) {
    hold(pass, shape);
    pass.draw_indexed(0..shape.count, 0, run.start as u32..run.end as u32);
}
/** Of copies of it, the first of which is number `from`, what may be in the picture. */
pub fn put_seen(pass: &mut wgpu::RenderPass, shape: &Shape, copies: (u32, &[Copy1]), sight: &Sight) {
    hold(pass, shape);
    for (n, copy) in (copies.0..).zip(copies.1) {
        let sees = |p: &&Piece| sight.sees(copy.ball(p.at, p.reach));
        let seen: Vec<_> = shape.pieces.iter().filter(sees).collect();
        // Neighbours are one draw.
        for on in seen.chunk_by(|a, b| a.faces.end == b.faces.start) {
            pass.draw_indexed(on[0].faces.start..on[on.len() - 1].faces.end, 0, n..n + 1);
        }
    }
}
