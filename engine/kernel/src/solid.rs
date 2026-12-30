//! One shape on the GPU, and how it is drawn.
use crate::shape;
use crate::tools::buffer;

pub const FLOOR: f32 = 120.0;

pub struct Shape {
    corners: wgpu::Buffer,
    faces: wgpu::Buffer,
    pub count: u32,
    /** The first of them, each once: enough for what is never seen from behind. */
    pub front: u32,
    pub reach: f32,
}

pub fn shape(device: &wgpu::Device, corners: &[f32], faces: &[u32]) -> Result<Shape, String> {
    let reach = shape::reach(corners, faces)?;
    let front = faces.len() as u32;
    let faces = shape::turned(corners, faces);
    Ok(Shape {
        reach,
        corners: buffer(device, bytemuck::cast_slice(corners), wgpu::BufferUsages::VERTEX),
        faces: buffer(device, bytemuck::cast_slice(&faces), wgpu::BufferUsages::INDEX),
        count: faces.len() as u32,
        front,
    })
}
pub fn floor(device: &wgpu::Device) -> Shape {
    let at = |x: f32, z: f32| [x * FLOOR, 0.0, z * FLOOR, 0.0, 1.0, 0.0, x * FLOOR, z * FLOOR];
    let corners = [at(-1.0, -1.0), at(-1.0, 1.0), at(1.0, 1.0), at(1.0, -1.0)].concat();
    shape(device, &corners, &[0, 1, 2, 0, 2, 3]).expect("the kernel's own floor")
}

pub fn put(pass: &mut wgpu::RenderPass, shape: &Shape, count: u32, run: std::ops::Range<usize>) {
    pass.set_vertex_buffer(0, shape.corners.slice(..));
    pass.set_index_buffer(shape.faces.slice(..), wgpu::IndexFormat::Uint32);
    pass.draw_indexed(0..count, 0, run.start as u32..run.end as u32);
}
