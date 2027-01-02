//! What the sun sees, all of it and beside that the piece the camera is close to, larger. Mostly nothing
//! of it moves, so each half is drawn only when it would show something else than before.
use crate::shader;
use crate::shape::{runs, Place};
use crate::solid::{put, Shape};
use crate::still::{Halves, Shown};
use crate::time::Clock;
use crate::tools::*;
use crate::world::{in_near, sun_dots, World};
use std::{cell::RefCell, collections::HashMap};

/** What is not so many dots wide may move without all being drawn again for it. */
const COUNTS: f32 = 8.0;

pub struct Sun {
    pub seen: wgpu::TextureView,
    /** For all and for the piece, each for what is closed and for what is open. */
    shades: [[wgpu::RenderPipeline; 2]; 2],
    /** Makes one half empty and leaves the other. */
    empty: wgpu::RenderPipeline,
    halves: RefCell<Halves>,
}
/** What one half shows: every shape with what is drawn of it. */
type Half<'a> = Vec<(&'a Shape, Vec<crate::level::Draw>)>;

impl Sun {
    pub fn new(device: &wgpu::Device, bare: &wgpu::BindGroupLayout) -> Sun {
        Sun {
            seen: picture(device, [SHADE_SIDE * 2, SHADE_SIDE], SHADE, 1),
            shades: shades(device, bare),
            empty: empty(device),
            halves: RefCell::default(),
        }
    }
    /** A shape is another one now. */
    pub fn forget(&self) {
        self.halves.borrow_mut().forget();
    }

    /** What half `n` shows, and that as a number. `all`: everything in each of its levels. */
    fn half<'a>(
        places: &[Place],
        parts: &'a HashMap<u32, Shape>,
        (seen, r, all): (&World, f32, bool),
        n: usize,
    ) -> (Half<'a>, Shown) {
        let dot = sun_dots(seen, r, SHADE_SIDE as f32)[n];
        let mut shown = Shown::new(&seen.sun_clip);
        if n == 1 {
            shown.also(&seen.near);
        }
        let mut half = Vec::new();
        for run in runs(places) {
            let part = places[run.start].part;
            let Some(shape) = parts.get(&part) else {
                continue;
            };
            let throws = run.filter(|i| !places[*i].around).map(|i| (i as u32, &places[i].copy));
            let draws: Vec<_> = if all {
                throws.flat_map(|(i, _)| shape.cut.whole(i..i + 1)).collect()
            } else {
                shape.cut.draws(throws, |at, reach| {
                    (n == 0 || in_near(seen, r, at, reach)).then_some(dot)
                })
            };
            for draw in &draws {
                shown.also(&[part, draw.level as u32, draw.faces.start, draw.faces.end]);
                for place in &places[draw.copies.start as usize..draw.copies.end as usize] {
                    if n == 1 || shape.reach * place.copy.at[3].abs() * 2.0 >= dot * COUNTS {
                        shown.also(&place.copy);
                    }
                }
            }
            half.push((shape, draws));
        }
        (half, shown)
    }

    pub fn draw(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        (places, parts): (&[Place], &HashMap<u32, Shape>),
        (copies, group): (&wgpu::Buffer, &wgpu::BindGroup),
        now: (&World, f32, bool),
        clock: &Clock,
    ) {
        let of = |n: usize| (n == 0 || now.0.near[2] > 0.0).then(|| Sun::half(places, parts, now, n));
        let halves = [of(0), of(1)];
        if now.2 {
            self.forget();
        }
        let shown = [0, 1].map(|n| halves[n].as_ref().map(|(_, shown)| *shown));
        let due = self.halves.borrow_mut().due(shown);
        if due == [false, false] {
            return;
        }
        let whole = due == [true, true];
        let mut kept = cleared(&self.seen, wgpu::StoreOp::Store);
        if !whole {
            kept.depth_ops = Some(wgpu::Operations {
                load: wgpu::LoadOp::Load,
                store: wgpu::StoreOp::Store,
            });
        }
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            depth_stencil_attachment: Some(kept),
            timestamp_writes: clock.of(0),
            ..Default::default()
        });
        let side = SHADE_SIDE as f32;
        for (n, half) in halves.iter().enumerate().filter(|(n, _)| due[*n]) {
            pass.set_viewport(side * n as f32, 0.0, side, side, 0.0, 1.0);
            if !whole {
                pass.set_pipeline(&self.empty);
                pass.draw(0..3, 0..1);
            }
            pass.set_bind_group(0, group, &[]);
            pass.set_vertex_buffer(1, copies.slice(..));
            for (shape, draws) in half.iter().flat_map(|(shapes, _)| shapes) {
                pass.set_pipeline(&self.shades[n][shape.sides() as usize]);
                put(&mut pass, shape, draws);
            }
        }
    }
}

/** One triangle as far away as can be, over whatever stands there. */
fn empty(device: &wgpu::Device) -> wgpu::RenderPipeline {
    let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some("empty"),
        source: wgpu::ShaderSource::Wgsl(shader::EMPTY.into()),
    });
    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("empty"),
        layout: None,
        vertex: wgpu::VertexState {
            module: &module,
            entry_point: Some("whole"),
            compilation_options: Default::default(),
            buffers: &[],
        },
        primitive: Default::default(),
        depth_stencil: Some(wgpu::DepthStencilState {
            format: SHADE,
            depth_write_enabled: Some(true),
            depth_compare: Some(wgpu::CompareFunction::Always),
            stencil: Default::default(),
            bias: Default::default(),
        }),
        multisample: Default::default(),
        fragment: None,
        multiview_mask: None,
        cache: None,
    })
}
