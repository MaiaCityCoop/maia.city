//! What the sun sees, then the world, then the look's own passes (look.rs) on wgpu.
use crate::facts::Facts;
use crate::lasting::{Copies, Lost};
use crate::look::Look;
use crate::shader;
use crate::shape::{self, runs, Copy1, Place};
use crate::solid::{floor, put, shape, Shape, FLOOR};
use crate::time::Clock;
use crate::tools::*;
use crate::world::{in_near, sight, sun_dots, world, Light, Sight, World};
use glam::Vec3;
use std::{collections::HashMap, rc::Rc};

struct Material {
    text: String,
    drawn: Rc<Drawn>,
    params: wgpu::Buffer,
    group: wgpu::BindGroup,
}
pub struct Gpu {
    pub device: wgpu::Device,
    queue: wgpu::Queue,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    /** What stands in the picture, four samples a pixel, and how it looks once it is lit. */
    facts: Facts,
    seen: [wgpu::TextureView; 2],
    shade: wgpu::TextureView,
    world: wgpu::Buffer,
    /** For the sun's own pass, where the sun's picture cannot be read yet, and for ours. */
    groups: [wgpu::BindGroup; 2],
    layouts: [wgpu::BindGroupLayout; 2],
    shades: [[wgpu::RenderPipeline; 2]; 2],
    look: Look,
    /** One for each of the look's lights. */
    lights: Vec<wgpu::RenderPipeline>,
    clock: Clock,
    copies: Copies,
    pub lost: Lost,
    floor: Shape,
    parts: HashMap<u32, Shape>,
    materials: HashMap<u32, Material>,
    pub light: Light,
    /** How many triangles the last picture had. */
    pub drawn: u32,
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
        let facts = Facts::new(&device, size);
        Gpu {
            shades: shades(&device, &bare),
            lights: facts.lights(&device, &look.lights, &layouts[0]),
            facts,
            seen,
            look,
            clock: Clock::new(&device, &queue),
            copies: Copies::new(&device),
            lost: Lost::of(&device),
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
            drawn: 0,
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

    /** Corners and faces of each of its levels (level.rs), the finest first. */
    pub fn part(&mut self, id: u32, levels: &[(Vec<f32>, Vec<u32>)]) -> Result<(), String> {
        if let Some(before) = self.parts.insert(id, shape(&self.device, levels)?) {
            before.end();
        }
        Ok(())
    }

    pub fn material(&mut self, id: u32, wgsl: &str, names: &[String], values: &[f32]) -> Result<(), String> {
        if names.len() != values.len() || !values.iter().all(|v| v.is_finite()) {
            return Err("every setting needs one number".into());
        }
        let text = shader::whole(wgsl, names)?;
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
        let drawn = self.surface(&text);
        self.materials.insert(
            id,
            Material {
                text,
                drawn,
                params,
                group,
            },
        );
        Ok(())
    }

    /** Another look; no surface knows of it. What is wrong with it leaves all as it was. */
    pub fn look(&mut self, given: crate::look::Given) -> Result<(), String> {
        let next = self.look.next(&self.device, given, &self.world, &self.seen)?;
        let Some(next) = next else {
            self.look.write(&self.queue);
            return Ok(());
        };
        self.lights = self.facts.lights(&self.device, &next.lights, &self.layouts[0]);
        self.look = next;
        self.look.write(&self.queue);
        Ok(())
    }

    pub fn tune(&mut self, values: &[f32]) -> Result<(), String> {
        self.look.tune(&self.queue, values)
    }

    /** How a surface is drawn. Many materials differ in their numbers only: they share it, for a GPU
     * works on each new one for a good part of a second. */
    fn surface(&self, text: &str) -> Rc<Drawn> {
        if let Some(same) = self.materials.values().find(|m| m.text == text) {
            return same.drawn.clone();
        }
        Rc::default()
    }

    fn resize(&mut self, size: [u32; 2]) {
        if size == [self.config.width, self.config.height] {
            return;
        }
        [self.config.width, self.config.height] = size;
        self.surface.configure(&self.device, &self.config);
        self.facts.resize(&self.device, size);
        self.seen = KEPT.map(|format| picture(&self.device, size, format, 1));
        self.look.resize(&self.device, size, &self.world, &self.seen);
    }

    fn reach(&self, places: &[Place]) -> f32 {
        let of = |p: &Place| {
            Vec3::from_slice(&p.copy.at).length() + self.parts.get(&p.part).map_or(0.0, |s| s.reach * p.copy.at[3])
        };
        places
            .iter()
            .filter(|p| !p.around)
            .map(of)
            .fold(0.5, f32::max)
            .min(FLOOR)
    }

    /** `all`: everything is drawn in each of its levels, seen or not, so that the GPU has had it once. */
    pub fn draw(
        &mut self,
        size: [u32; 2],
        camera: &[f32],
        numbers: &[f32],
        (level, all): (u32, bool),
    ) -> Result<(), String> {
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
        let bytes = bytemuck::cast_slice(&copies);
        let given = self.copies.put(&self.device, &self.queue, bytes);
        let frame = match self.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            _ => return Ok(()),
        };
        let view = frame.texture.create_view(&Default::default());
        let mut encoder = self.device.create_command_encoder(&Default::default());
        self.sun_pass(&mut encoder, &places, &given, (&seen, r, all));
        let sight = (!all).then(|| sight(&seen));
        self.drawn = self.main_pass(&mut encoder, &places, (&given, &copies), sight);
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
        (seen, r, all): (&World, f32, bool),
    ) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            depth_stencil_attachment: Some(cleared(&self.shade, wgpu::StoreOp::Store)),
            timestamp_writes: self.clock.of(0),
            ..Default::default()
        });
        pass.set_bind_group(0, &self.groups[0], &[]);
        pass.set_vertex_buffer(1, copies.slice(..));
        let dots = sun_dots(seen, r, SHADE_SIDE as f32);
        for (n, pipelines) in self
            .shades
            .iter()
            .enumerate()
            .take(if seen.near[2] > 0.0 { 2 } else { 1 })
        {
            let side = SHADE_SIDE as f32;
            pass.set_viewport(side * n as f32, 0.0, side, side, 0.0, 1.0);
            for run in runs(places) {
                let Some(shape) = self.parts.get(&places[run.start].part) else {
                    continue;
                };
                pass.set_pipeline(&pipelines[shape.sides() as usize]);
                let throws = run.filter(|i| !places[*i].around).map(|i| (i as u32, &places[i].copy));
                let draws = if all {
                    throws.flat_map(|(i, _)| shape.cut.whole(i..i + 1)).collect()
                } else {
                    shape.cut.draws(throws, |at, reach| {
                        (n == 0 || in_near(seen, r, at, reach)).then_some(dots[n])
                    })
                };
                put(&mut pass, shape, &draws);
            }
        }
    }

    /** Puts a material on for this turn, if it has anything to do in it. */
    fn wear(&self, pass: &mut wgpu::RenderPass, id: u32, how: (Turn, Sides)) -> Option<&wgpu::BindGroup> {
        let m = self.materials.get(&id)?;
        let groups = [Some(&self.layouts[0]), Some(&self.layouts[1])];
        pass.set_pipeline(m.drawn.at(&self.device, &groups, &m.text, how)?);
        Some(&m.group)
    }

    fn main_pass(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        places: &[Place],
        (given, copies): (&wgpu::Buffer, &[Copy1]),
        sight: Option<Sight>,
    ) -> u32 {
        let mut drawn = 0;
        let mut pass = self.facts.begin(encoder, &self.clock);
        pass.set_bind_group(0, &self.groups[1], &[]);
        pass.set_vertex_buffer(1, given.slice(..));
        for turn in TURNS {
            for run in runs(places) {
                let first = &places[run.start];
                let Some(shape) = self.parts.get(&first.part) else {
                    continue;
                };
                // What stands round everything is seen from within only.
                let sides = if places[run.clone()].iter().all(|p| p.around) {
                    Sides::Outside
                } else {
                    shape.sides()
                };
                let Some(group) = self.wear(&mut pass, first.material, (turn, sides)) else {
                    continue;
                };
                pass.set_bind_group(1, group, &[]);
                let numbered = (run.start as u32..).zip(&copies[run.clone()]);
                let draws = match &sight {
                    Some(sight) => shape.cut.draws(numbered, |at, reach| sight.pixel(at, reach)),
                    None => shape.cut.whole(run.start as u32..run.end as u32),
                };
                let many = put(&mut pass, shape, &draws);
                drawn += if turn == Turn::Outline { 0 } else { many };
            }
            if let Some(group) = self.wear(&mut pass, self.light.floor, (turn, Sides::Outside)) {
                pass.set_bind_group(1, group, &[]);
                let own = places.len() as u32;
                put(&mut pass, &self.floor, &self.floor.cut.whole(own..own + 1));
            }
        }
        drop(pass);
        let light = (&self.lights[self.look.which()], &self.groups[1]);
        self.facts.light(encoder, &self.seen, light, &self.clock);
        drawn
    }
}
