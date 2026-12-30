//! What the surfaces in the picture are, four samples a pixel, and the light that is worked out from it
//! afterwards: once for each surface that a pixel shows, and not once for each triangle that touches it.
use crate::lit::Light;
use crate::time::Clock;
use crate::tools::*;

/** As shaded.wgsl writes them: both normals, the color with its coat, the kind, the distance. */
pub const FACTS: [wgpu::TextureFormat; 4] = [
    wgpu::TextureFormat::Rgba16Uint,
    wgpu::TextureFormat::Rgba8Unorm,
    wgpu::TextureFormat::Rgba8Unorm,
    wgpu::TextureFormat::R32Float,
];

pub struct Facts {
    many: [wgpu::TextureView; 4],
    depth: wgpu::TextureView,
    layout: wgpu::BindGroupLayout,
    group: wgpu::BindGroup,
}
impl Facts {
    pub fn new(device: &wgpu::Device, size: [u32; 2]) -> Facts {
        let mut entries = [entry(0, UNIFORM); 4];
        for (i, format) in FACTS.iter().enumerate() {
            let whole = *format == wgpu::TextureFormat::Rgba16Uint;
            let read = wgpu::BindingType::Texture {
                sample_type: if whole {
                    wgpu::TextureSampleType::Uint
                } else {
                    wgpu::TextureSampleType::Float { filterable: false }
                },
                view_dimension: wgpu::TextureViewDimension::D2,
                multisampled: true,
            };
            entries[i] = entry(i as u32, read);
        }
        Facts::of(device, size, layout(device, &entries))
    }
    fn of(device: &wgpu::Device, size: [u32; 2], layout: wgpu::BindGroupLayout) -> Facts {
        let many = FACTS.map(|format| picture(device, size, format, SAMPLES));
        let entries: Vec<_> = (0..)
            .zip(&many)
            .map(|(binding, view)| wgpu::BindGroupEntry {
                binding,
                resource: wgpu::BindingResource::TextureView(view),
            })
            .collect();
        let group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &layout,
            entries: &entries,
        });
        Facts {
            depth: picture(device, size, DEPTH, SAMPLES),
            many,
            layout,
            group,
        }
    }
    /** For a picture of another size. The memory of the old ones is free at once. */
    pub fn resize(&mut self, device: &wgpu::Device, size: [u32; 2]) {
        let before = std::mem::replace(self, Facts::of(device, size, self.layout.clone()));
        before.many.iter().for_each(|view| view.texture().destroy());
        before.depth.texture().destroy();
    }
    /** How the picture is lit, in each of a look's lights. */
    pub fn lights(
        &self,
        device: &wgpu::Device,
        lights: &[Light],
        world: &wgpu::BindGroupLayout,
    ) -> Vec<wgpu::RenderPipeline> {
        let of = |light: &Light| {
            let pass = Pass {
                text: &light.lit,
                vertex: "whole",
                fragment: Some(("lit", &KEPT)),
                shapes: false,
                deep: false,
                groups: &[Some(world), Some(&self.layout)],
                turn: Turn::Only,
            };
            pipeline(device, pass)
        };
        lights.iter().map(of).collect()
    }
    /** The pass in which the surfaces say what they are. */
    pub fn begin<'a>(&self, encoder: &'a mut wgpu::CommandEncoder, clock: &Clock) -> wgpu::RenderPass<'a> {
        let to = [0, 1, 2, 3].map(|i| kept(&self.many[i]));
        encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            color_attachments: &to,
            depth_stencil_attachment: Some(cleared(&self.depth, wgpu::StoreOp::Discard)),
            timestamp_writes: clock.from(1),
            ..Default::default()
        })
    }
    /** And the light, over all of it. */
    pub fn light(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        seen: &[wgpu::TextureView; 2],
        (pipeline, world): (&wgpu::RenderPipeline, &wgpu::BindGroup),
        clock: &Clock,
    ) {
        let to = [0, 1].map(|i| kept(&seen[i]));
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            color_attachments: &to,
            timestamp_writes: clock.till(1),
            ..Default::default()
        });
        pass.set_pipeline(pipeline);
        pass.set_bind_group(0, world, &[]);
        pass.set_bind_group(1, &self.group, &[]);
        pass.draw(0..3, 0..1);
    }
}
fn kept(view: &wgpu::TextureView) -> Option<wgpu::RenderPassColorAttachment<'_>> {
    Some(wgpu::RenderPassColorAttachment {
        view,
        depth_slice: None,
        resolve_target: None,
        ops: wgpu::Operations {
            load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
            store: wgpu::StoreOp::Store,
        },
    })
}
