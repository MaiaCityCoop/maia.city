//! What the sun sees, then the world, then the look's own passes (look.rs) on wgpu.
use crate::look::Look;
use crate::pictures;
use crate::shader;
use crate::shape::{self, runs, Copy1, Place};
use crate::time::Clock;
use crate::tools::*;
use crate::world::{in_near, world, Light, World};
use glam::Vec3;
use std::collections::HashMap;

/** The floor: a square this many metres from the middle to its edge. */
const FLOOR: f32 = 120.0;

struct Shape {
    corners: wgpu::Buffer,
    faces: wgpu::Buffer,
    count: u32,
    reach: f32,
}
struct Material {
    /** As it was given, to be made again under another look. */
    given: (String, Vec<String>),
    text: String,
    pipeline: wgpu::RenderPipeline,
    params: wgpu::Buffer,
    group: wgpu::BindGroup,
}
pub struct Gpu {
    device: wgpu::Device,
    queue: wgpu::Queue,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    /** Four samples a pixel, and what they come to. */
    many: [wgpu::TextureView; 2],
    seen: [wgpu::TextureView; 2],
    depth: wgpu::TextureView,
    shade: wgpu::TextureView,
    world: wgpu::Buffer,
    /** For the sun's own pass, where the sun's picture cannot be read yet, and for ours. */
    groups: [wgpu::BindGroup; 2],
    bare: wgpu::BindGroupLayout,
    layouts: [wgpu::BindGroupLayout; 2],
    above: wgpu::RenderPipeline,
    /** All that the sun sees, and the piece of it that the camera is close to. */
    shades: [wgpu::RenderPipeline; 2],
    look: Look,
    pictures: wgpu::Texture,
    clock: Clock,
    floor: Shape,
    parts: HashMap<u32, Shape>,
    materials: HashMap<u32, Material>,
    pub light: Light,
}

fn shape(device: &wgpu::Device, corners: &[f32], faces: &[u32]) -> Result<Shape, String> {
    Ok(Shape {
        reach: shape::reach(corners, faces)?,
        corners: buffer(device, bytemuck::cast_slice(corners), wgpu::BufferUsages::VERTEX),
        faces: buffer(device, bytemuck::cast_slice(faces), wgpu::BufferUsages::INDEX),
        count: faces.len() as u32,
    })
}
fn floor(device: &wgpu::Device) -> Shape {
    let at = |x: f32, z: f32| [x * FLOOR, 0.0, z * FLOOR, 0.0, 1.0, 0.0, x * FLOOR, z * FLOOR];
    let corners = [at(-1.0, -1.0), at(-1.0, 1.0), at(1.0, 1.0), at(1.0, -1.0)].concat();
    shape(device, &corners, &[0, 1, 2, 0, 2, 3]).expect("the kernel's own floor")
}

impl Gpu {
    pub async fn open(canvas: web_sys::HtmlCanvasElement) -> Result<Gpu, String> {
        let size = [canvas.width().max(1), canvas.height().max(1)];
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let surface = instance
            .create_surface(wgpu::SurfaceTarget::Canvas(canvas))
            .map_err(|e| e.to_string())?;
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                compatible_surface: Some(&surface),
                ..Default::default()
            })
            .await
            .map_err(|e| e.to_string())?;
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor {
                required_features: adapter.features() & Clock::WANTS,
                ..Default::default()
            })
            .await
            .map_err(|e| e.to_string())?;
        let config = surface
            .get_default_config(&adapter, size[0], size[1])
            .ok_or("no picture on this canvas")?;
        surface.configure(&device, &config);
        Ok(Gpu::with(device, queue, surface, config))
    }

    fn with(
        device: wgpu::Device,
        queue: wgpu::Queue,
        surface: wgpu::Surface<'static>,
        config: wgpu::SurfaceConfiguration,
    ) -> Gpu {
        let compared = wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Comparison);
        let sun_picture = wgpu::BindingType::Texture {
            sample_type: wgpu::TextureSampleType::Depth,
            view_dimension: wgpu::TextureViewDimension::D2,
            multisampled: false,
        };
        let entries = [
            entry(0, UNIFORM),
            entry(1, sun_picture),
            entry(2, compared),
            entry(3, UNIFORM),
            entry(4, NOISE_TABLE),
        ];
        let [bare, world_layout] = [&entries[..1], &entries[..]].map(|e| layout(&device, e));
        let layouts = [world_layout, layout(&device, &[entry(0, UNIFORM)])];
        let world = buffer(
            &device,
            bytemuck::bytes_of(&<World as bytemuck::Zeroable>::zeroed()),
            IS_UNIFORM,
        );
        let size = [config.width, config.height];
        let seen = KEPT.map(|format| picture(&device, size, format, 1));
        let look = Look::plain(&device, config.format, &world, &seen);
        let shade = picture(&device, [SHADE_SIDE * 2, SHADE_SIDE], SHADE, 1);
        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            compare: Some(wgpu::CompareFunction::LessEqual),
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let noise = noise_table(&device, &queue);
        let read = [&bare, &layouts[0]];
        let groups = groups(&device, read, &world, &shade, &sampler, &look.numbers, &noise);
        let own = shader::own(&look.light).expect("the kernel's own light");
        let [above, all, near] = own_passes(&device, &own, &bare, &layouts[0]);
        Gpu {
            above,
            shades: [all, near],
            many: KEPT.map(|format| picture(&device, size, format, SAMPLES)),
            depth: picture(&device, size, DEPTH, SAMPLES),
            seen,
            look,
            pictures: room(&device, [1, 1], 1),
            clock: Clock::new(&device, &queue),
            bare,
            floor: floor(&device),
            parts: HashMap::new(),
            materials: HashMap::new(),
            light: Light {
                height: 40.0,
                turn: 30.0,
                strength: 3.0,
                warmth: 0.3,
                sky: 1.0,
                floor: 0,
            },
            device,
            queue,
            surface,
            config,
            shade,
            world,
            groups,
            layouts,
        }
    }

    pub fn part(&mut self, id: u32, corners: &[f32], faces: &[u32]) -> Result<(), String> {
        self.parts.insert(id, shape(&self.device, corners, faces)?);
        Ok(())
    }

    pub fn material(&mut self, id: u32, wgsl: &str, names: &[String], values: &[f32]) -> Result<(), String> {
        if names.len() != values.len() || !values.iter().all(|v| v.is_finite()) {
            return Err("every setting needs one number".into());
        }
        let text = shader::whole(wgsl, names, &self.look.light)?;
        // The last one is Params' own none_; a uniform's size is a multiple of 16 bytes.
        let mut numbers = values.to_vec();
        numbers.resize((values.len() / 4 + 1) * 4, 0.0);
        if let Some(known) = self.materials.get(&id).filter(|m| m.text == text) {
            self.queue
                .write_buffer(&known.params, 0, bytemuck::cast_slice(&numbers));
            return Ok(());
        }
        let params = buffer(&self.device, bytemuck::cast_slice(&numbers), IS_UNIFORM);
        let group = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &self.layouts[1],
            entries: &[wgpu::BindGroupEntry {
                binding: 0,
                resource: params.as_entire_binding(),
            }],
        });
        let pipeline = self.surface(&text);
        self.materials.insert(
            id,
            Material {
                given: (wgsl.to_string(), names.to_vec()),
                text,
                pipeline,
                params,
                group,
            },
        );
        Ok(())
    }

    /** Another look: every material is made again in its light. What is wrong with it leaves all as
     * it was. */
    pub fn look(&mut self, given: crate::look::Given) -> Result<(), String> {
        let next = self.look.next(&self.device, given, &self.world, &self.seen)?;
        let Some(next) = next else {
            self.look.write(&self.queue);
            return Ok(());
        };
        let own = shader::own(&next.light)?;
        let all = self.materials.iter().map(|(id, m)| {
            let text = shader::whole(&m.given.0, &m.given.1, &next.light)?;
            Ok((*id, text))
        });
        let texts = all.collect::<Result<Vec<_>, String>>()?;
        let [above, all, near] = own_passes(&self.device, &own, &self.bare, &self.layouts[0]);
        (self.above, self.shades) = (above, [all, near]);
        for (id, text) in texts {
            let made = self.surface(&text);
            if let Some(m) = self.materials.get_mut(&id) {
                (m.text, m.pipeline) = (text, made);
            }
        }
        self.look = next;
        self.look.write(&self.queue);
        Ok(())
    }

    pub fn tune(&mut self, values: &[f32]) -> Result<(), String> {
        self.look.tune(&self.queue, values)
    }

    /** Room for so many photographs of one size, for the look's passes. picture() fills it. */
    pub fn pictures(&mut self, size: [u32; 2], many: u32) -> Result<(), String> {
        pictures::check(size, many)?;
        self.pictures = room(&self.device, size, many);
        self.look
            .pictures(&self.device, all_pictures(&self.pictures), &self.world, &self.seen);
        Ok(())
    }
    pub fn picture(&self, which: u32, halved: u32, canvas: web_sys::OffscreenCanvas) -> Result<(), String> {
        put_picture(&self.queue, &self.pictures, [which, halved], canvas)
    }

    fn surface(&self, text: &str) -> wgpu::RenderPipeline {
        let pass = Pass {
            text,
            vertex: "corner",
            fragment: Some(("shaded", &KEPT)),
            shapes: true,
            deep: true,
            groups: &[Some(&self.layouts[0]), Some(&self.layouts[1])],
        };
        pipeline(&self.device, pass)
    }

    fn resize(&mut self, size: [u32; 2]) {
        if size == [self.config.width, self.config.height] {
            return;
        }
        [self.config.width, self.config.height] = size;
        self.surface.configure(&self.device, &self.config);
        self.many = KEPT.map(|format| picture(&self.device, size, format, SAMPLES));
        self.seen = KEPT.map(|format| picture(&self.device, size, format, 1));
        self.depth = picture(&self.device, size, DEPTH, SAMPLES);
        self.look.resize(&self.device, size, &self.world, &self.seen);
    }

    fn reach(&self, places: &[Place]) -> f32 {
        let of = |p: &Place| {
            Vec3::from_slice(&p.copy.at).length() + self.parts.get(&p.part).map_or(0.0, |s| s.reach * p.copy.at[3])
        };
        places.iter().map(of).fold(0.5, f32::max).min(FLOOR)
    }

    pub fn draw(&mut self, size: [u32; 2], camera: &[f32], numbers: &[f32], level: u32) -> Result<(), String> {
        if camera.len() != 9 || !camera.iter().all(|c| c.is_finite()) || size.contains(&0) {
            return Err("a camera has 9 numbers, a picture a size".into());
        }
        let places = shape::places(numbers)?;
        self.resize(size);
        let r = self.reach(&places);
        let seen = world(camera, size, &self.light, r);
        self.queue.write_buffer(&self.world, 0, bytemuck::bytes_of(&seen));
        let mut copies: Vec<Copy1> = places.iter().map(|p| p.copy).collect();
        copies.push(Copy1 {
            at: [0.0, 0.0, 0.0, 1.0],
            turn: [0.0, 0.0, 0.0, 1.0],
            seed: 0.0,
        });
        let copies = buffer(&self.device, bytemuck::cast_slice(&copies), wgpu::BufferUsages::VERTEX);
        let frame = match self.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            _ => return Ok(()),
        };
        let view = frame.texture.create_view(&Default::default());
        let mut encoder = self.device.create_command_encoder(&Default::default());
        self.sun_pass(&mut encoder, &places, &copies, (&seen, r));
        self.main_pass(&mut encoder, &places, &copies);
        self.look.draw(&mut encoder, &view, level, &self.clock);
        self.clock.end(&mut encoder);
        self.queue.submit([encoder.finish()]);
        self.clock.ask();
        self.queue.present(frame);
        Ok(())
    }

    pub fn times(&self) -> Vec<f32> {
        self.clock.take()
    }

    pub fn finished(&self, done: impl FnOnce() + Send + 'static) {
        self.queue.on_submitted_work_done(done);
    }

    fn sun_pass(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        places: &[Place],
        copies: &wgpu::Buffer,
        (seen, r): (&World, f32),
    ) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            depth_stencil_attachment: Some(cleared(&self.shade, wgpu::StoreOp::Store)),
            timestamp_writes: self.clock.of(0),
            ..Default::default()
        });
        pass.set_bind_group(0, &self.groups[0], &[]);
        pass.set_vertex_buffer(1, copies.slice(..));
        for (n, pipeline) in self
            .shades
            .iter()
            .enumerate()
            .take(if seen.near[2] > 0.0 { 2 } else { 1 })
        {
            let side = SHADE_SIDE as f32;
            pass.set_viewport(side * n as f32, 0.0, side, side, 0.0, 1.0);
            pass.set_pipeline(pipeline);
            for run in runs(places) {
                let Some(shape) = self.parts.get(&places[run.start].part) else {
                    continue;
                };
                let there = |i: &usize| {
                    let [x, y, z, size] = places[*i].copy.at;
                    n == 0 || in_near(seen, r, Vec3::new(x, y, z), shape.reach * size)
                };
                // Neighbours that count are still one draw.
                for on in run.filter(there).collect::<Vec<_>>().chunk_by(|a, b| a + 1 == *b) {
                    put(&mut pass, shape, on[0]..on[on.len() - 1] + 1);
                }
            }
        }
    }

    fn main_pass(&self, encoder: &mut wgpu::CommandEncoder, places: &[Place], copies: &wgpu::Buffer) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            color_attachments: &[0, 1].map(|i| {
                Some(wgpu::RenderPassColorAttachment {
                    view: &self.many[i],
                    depth_slice: None,
                    resolve_target: Some(&self.seen[i]),
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                        store: wgpu::StoreOp::Discard,
                    },
                })
            }),
            depth_stencil_attachment: Some(cleared(&self.depth, wgpu::StoreOp::Discard)),
            timestamp_writes: self.clock.of(1),
            ..Default::default()
        });
        pass.set_bind_group(0, &self.groups[1], &[]);
        pass.set_vertex_buffer(1, copies.slice(..));
        for run in runs(places) {
            let first = &places[run.start];
            if let (Some(shape), Some(m)) = (self.parts.get(&first.part), self.materials.get(&first.material)) {
                pass.set_pipeline(&m.pipeline);
                pass.set_bind_group(1, &m.group, &[]);
                put(&mut pass, shape, run);
            }
        }
        if let Some(m) = self.materials.get(&self.light.floor) {
            pass.set_pipeline(&m.pipeline);
            pass.set_bind_group(1, &m.group, &[]);
            put(&mut pass, &self.floor, places.len()..places.len() + 1);
        }
        pass.set_pipeline(&self.above);
        pass.draw(0..3, 0..1);
    }
}

fn put(pass: &mut wgpu::RenderPass, shape: &Shape, run: std::ops::Range<usize>) {
    pass.set_vertex_buffer(0, shape.corners.slice(..));
    pass.set_index_buffer(shape.faces.slice(..), wgpu::IndexFormat::Uint32);
    pass.draw_indexed(0..shape.count, 0, run.start as u32..run.end as u32);
}
