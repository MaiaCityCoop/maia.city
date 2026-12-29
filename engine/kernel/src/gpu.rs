//! Two passes on wgpu: what the sun sees, then the picture.
use crate::shader;
use crate::shape::{self, Copy1, Place};
use glam::{Mat4, Vec3};
use std::collections::HashMap;
use wgpu::util::DeviceExt;

const DEPTH: wgpu::TextureFormat = wgpu::TextureFormat::Depth32Float;
/** The sun's picture, in pixels a side, and how often each of ours is looked at. */
const SHADE: u32 = 4096;
const SAMPLES: u32 = 4;
/** The floor: a square this many metres from the middle to its edge. */
const FLOOR: f32 = 120.0;

pub struct Light {
    pub height: f32,
    pub turn: f32,
    pub strength: f32,
    pub warmth: f32,
    pub sky: f32,
    pub floor: u32,
}
struct Shape {
    corners: wgpu::Buffer,
    faces: wgpu::Buffer,
    count: u32,
    reach: f32,
}
struct Material {
    text: String,
    pipeline: wgpu::RenderPipeline,
    params: wgpu::Buffer,
    group: wgpu::BindGroup,
}
/** What wgsl/light.wgsl calls World. */
#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
struct World {
    clip: Mat4,
    sun_clip: Mat4,
    unclip: Mat4,
    eye: [f32; 4],
    sun: [f32; 4],
    sun_color: [f32; 4],
    sky: [f32; 4],
    fade: [f32; 4],
}
pub struct Gpu {
    device: wgpu::Device,
    queue: wgpu::Queue,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    color: wgpu::TextureView,
    depth: wgpu::TextureView,
    shade: wgpu::TextureView,
    world: wgpu::Buffer,
    /** For the sun's own pass, where the sun's picture cannot be read yet, and for ours. */
    groups: [wgpu::BindGroup; 2],
    layouts: [wgpu::BindGroupLayout; 2],
    above: wgpu::RenderPipeline,
    shades: wgpu::RenderPipeline,
    floor: Shape,
    parts: HashMap<u32, Shape>,
    materials: HashMap<u32, Material>,
    pub light: Light,
}

const CORNER: wgpu::VertexBufferLayout = wgpu::VertexBufferLayout {
    array_stride: 32,
    step_mode: wgpu::VertexStepMode::Vertex,
    attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x2],
};
const COPY: wgpu::VertexBufferLayout = wgpu::VertexBufferLayout {
    array_stride: std::mem::size_of::<Copy1>() as u64,
    step_mode: wgpu::VertexStepMode::Instance,
    attributes: &wgpu::vertex_attr_array![3 => Float32x4, 4 => Float32x4, 5 => Float32],
};

/** One pipeline of the kernel: which functions, what it writes. */
struct Pass<'a> {
    text: &'a str,
    vertex: &'a str,
    fragment: Option<(&'a str, wgpu::TextureFormat)>,
    shapes: bool,
    groups: &'a [Option<&'a wgpu::BindGroupLayout>],
}
fn pipeline(device: &wgpu::Device, p: Pass) -> wgpu::RenderPipeline {
    let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some(p.vertex),
        source: wgpu::ShaderSource::Wgsl(p.text.into()),
    });
    let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: None,
        bind_group_layouts: p.groups,
        immediate_size: 0,
    });
    let targets = p
        .fragment
        .map(|(_, format)| [Some(wgpu::ColorTargetState::from(format))]);
    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some(p.vertex),
        layout: Some(&layout),
        vertex: wgpu::VertexState {
            module: &module,
            entry_point: Some(p.vertex),
            compilation_options: Default::default(),
            buffers: if p.shapes { &[Some(CORNER), Some(COPY)] } else { &[] },
        },
        primitive: Default::default(),
        depth_stencil: Some(wgpu::DepthStencilState {
            format: DEPTH,
            depth_write_enabled: Some(p.shapes),
            depth_compare: Some(wgpu::CompareFunction::LessEqual),
            stencil: Default::default(),
            bias: wgpu::DepthBiasState {
                constant: 0,
                slope_scale: if p.fragment.is_none() { 2.0 } else { 0.0 },
                clamp: 0.0,
            },
        }),
        multisample: wgpu::MultisampleState {
            count: if p.fragment.is_none() { 1 } else { SAMPLES },
            ..Default::default()
        },
        fragment: p.fragment.as_ref().map(|(name, _)| wgpu::FragmentState {
            module: &module,
            entry_point: Some(name),
            compilation_options: Default::default(),
            targets: targets.as_ref().unwrap(),
        }),
        multiview_mask: None,
        cache: None,
    })
}

fn picture(device: &wgpu::Device, size: [u32; 2], format: wgpu::TextureFormat, samples: u32) -> wgpu::TextureView {
    let texture = device.create_texture(&wgpu::TextureDescriptor {
        label: None,
        size: wgpu::Extent3d {
            width: size[0],
            height: size[1],
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: samples,
        dimension: wgpu::TextureDimension::D2,
        format,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT
            | if samples == 1 {
                wgpu::TextureUsages::TEXTURE_BINDING
            } else {
                wgpu::TextureUsages::empty()
            },
        view_formats: &[],
        texture_binding_view_dimension: None,
    });
    texture.create_view(&Default::default())
}
fn buffer(device: &wgpu::Device, bytes: &[u8], usage: wgpu::BufferUsages) -> wgpu::Buffer {
    device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: None,
        contents: bytes,
        usage,
    })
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

fn entry(binding: u32, ty: wgpu::BindingType) -> wgpu::BindGroupLayoutEntry {
    let visibility = wgpu::ShaderStages::VERTEX_FRAGMENT;
    wgpu::BindGroupLayoutEntry {
        binding,
        visibility,
        ty,
        count: None,
    }
}
fn layout(device: &wgpu::Device, entries: &[wgpu::BindGroupLayoutEntry]) -> wgpu::BindGroupLayout {
    device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: None, entries })
}
const UNIFORM: wgpu::BindingType = wgpu::BindingType::Buffer {
    ty: wgpu::BufferBindingType::Uniform,
    has_dynamic_offset: false,
    min_binding_size: None,
};
const IS_UNIFORM: wgpu::BufferUsages = wgpu::BufferUsages::UNIFORM.union(wgpu::BufferUsages::COPY_DST);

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
            .request_device(&Default::default())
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
        let entries = [entry(0, UNIFORM), entry(1, sun_picture), entry(2, compared)];
        let [bare, world_layout] = [&entries[..1], &entries[..]].map(|e| layout(&device, e));
        let layouts = [world_layout, layout(&device, &[entry(0, UNIFORM)])];
        let world = buffer(
            &device,
            bytemuck::bytes_of(&<World as bytemuck::Zeroable>::zeroed()),
            IS_UNIFORM,
        );
        let shade = picture(&device, [SHADE; 2], DEPTH, 1);
        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            compare: Some(wgpu::CompareFunction::LessEqual),
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let bound = [
            wgpu::BindGroupEntry {
                binding: 0,
                resource: world.as_entire_binding(),
            },
            wgpu::BindGroupEntry {
                binding: 1,
                resource: wgpu::BindingResource::TextureView(&shade),
            },
            wgpu::BindGroupEntry {
                binding: 2,
                resource: wgpu::BindingResource::Sampler(&sampler),
            },
        ];
        let group = |layout, entries| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout,
                entries,
            })
        };
        let groups = [group(&bare, &bound[..1]), group(&layouts[0], &bound[..])];
        let own = shader::own();
        let pass = |vertex, fragment, shapes, layout| Pass {
            text: &own,
            vertex,
            fragment,
            shapes,
            groups: layout,
        };
        let size = [config.width, config.height];
        Gpu {
            above: pipeline(
                &device,
                pass("whole", Some(("above", config.format)), false, &[Some(&layouts[0])]),
            ),
            shades: pipeline(&device, pass("corner_shade", None, true, &[Some(&bare)])),
            color: picture(&device, size, config.format, SAMPLES),
            depth: picture(&device, size, DEPTH, SAMPLES),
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
        let pass = Pass {
            text: &text,
            vertex: "corner",
            fragment: Some(("shaded", self.config.format)),
            shapes: true,
            groups: &[Some(&self.layouts[0]), Some(&self.layouts[1])],
        };
        let pipeline = pipeline(&self.device, pass);
        self.materials.insert(
            id,
            Material {
                text,
                pipeline,
                params,
                group,
            },
        );
        Ok(())
    }

    fn resize(&mut self, size: [u32; 2]) {
        if size == [self.config.width, self.config.height] {
            return;
        }
        [self.config.width, self.config.height] = size;
        self.surface.configure(&self.device, &self.config);
        self.color = picture(&self.device, size, self.config.format, SAMPLES);
        self.depth = picture(&self.device, size, DEPTH, SAMPLES);
    }

    fn look(&self, camera: &[f32], places: &[Place]) -> World {
        let eye = Vec3::from_slice(camera);
        let to = Vec3::from_slice(&camera[3..]);
        let up = if (to - eye).normalize_or_zero().y.abs() > 0.999 {
            Vec3::Z
        } else {
            Vec3::Y
        };
        let wide = self.config.width as f32 / self.config.height as f32;
        let fov = camera[6].clamp(1.0, 150.0).to_radians();
        let clip = Mat4::perspective_rh(fov, wide, 0.02, 400.0) * Mat4::look_at_rh(eye, to, up);

        let l = &self.light;
        let (h, t) = (l.height.to_radians(), l.turn.to_radians());
        let sun = Vec3::new(h.cos() * t.sin(), h.sin(), h.cos() * t.cos());
        // The sun looks at everything that stands there, and at no more, so its picture is sharp.
        let reach = |p: &Place| {
            Vec3::from_slice(&p.copy.at).length() + self.parts.get(&p.part).map_or(0.0, |s| s.reach * p.copy.at[3])
        };
        let r = places.iter().map(reach).fold(0.5, f32::max).min(FLOOR);
        let sun_up = if h.sin() > 0.99 { Vec3::Z } else { Vec3::Y };
        let sun_clip =
            Mat4::orthographic_rh(-r, r, -r, r, 0.0, r * 4.0) * Mat4::look_at_rh(sun * r * 2.0, Vec3::ZERO, sun_up);
        let warm = Vec3::ONE.lerp(Vec3::new(1.0, 0.72, 0.42), l.warmth.clamp(0.0, 1.0)) * l.strength;
        World {
            clip,
            sun_clip,
            unclip: clip.inverse(),
            eye: eye.extend(1.0).into(),
            sun: sun.extend(0.0).into(),
            sun_color: warm.extend(0.0).into(),
            sky: [l.sky, 0.0, 0.0, 0.0],
            fade: [
                camera[7].clamp(0.0, 1.0),
                self.config.width as f32,
                self.config.height as f32,
                r.max(4.0),
            ],
        }
    }

    pub fn draw(&mut self, size: [u32; 2], camera: &[f32], numbers: &[f32]) -> Result<(), String> {
        if camera.len() != 8 || !camera.iter().all(|c| c.is_finite()) || size.contains(&0) {
            return Err("a camera has 8 numbers, a picture a size".into());
        }
        let places = shape::places(numbers)?;
        self.resize(size);
        self.queue
            .write_buffer(&self.world, 0, bytemuck::bytes_of(&self.look(camera, &places)));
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
        self.sun_pass(&mut encoder, &places, &copies);
        self.main_pass(&mut encoder, &view, &places, &copies);
        self.queue.submit([encoder.finish()]);
        self.queue.present(frame);
        Ok(())
    }

    pub fn finished(&self, done: impl FnOnce() + Send + 'static) {
        self.queue.on_submitted_work_done(done);
    }

    fn sun_pass(&self, encoder: &mut wgpu::CommandEncoder, places: &[Place], copies: &wgpu::Buffer) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            depth_stencil_attachment: Some(cleared(&self.shade)),
            ..Default::default()
        });
        pass.set_pipeline(&self.shades);
        pass.set_bind_group(0, &self.groups[0], &[]);
        pass.set_vertex_buffer(1, copies.slice(..));
        for run in runs(places) {
            if let Some(shape) = self.parts.get(&places[run.start].part) {
                put(&mut pass, shape, run);
            }
        }
    }

    fn main_pass(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        view: &wgpu::TextureView,
        places: &[Place],
        copies: &wgpu::Buffer,
    ) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: &self.color,
                depth_slice: None,
                resolve_target: Some(view),
                ops: wgpu::Operations {
                    load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                    store: wgpu::StoreOp::Discard,
                },
            })],
            depth_stencil_attachment: Some(cleared(&self.depth)),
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

fn cleared(view: &wgpu::TextureView) -> wgpu::RenderPassDepthStencilAttachment<'_> {
    wgpu::RenderPassDepthStencilAttachment {
        view,
        depth_ops: Some(wgpu::Operations {
            load: wgpu::LoadOp::Clear(1.0),
            store: wgpu::StoreOp::Store,
        }),
        stencil_ops: None,
    }
}
fn put(pass: &mut wgpu::RenderPass, shape: &Shape, run: std::ops::Range<usize>) {
    pass.set_vertex_buffer(0, shape.corners.slice(..));
    pass.set_index_buffer(shape.faces.slice(..), wgpu::IndexFormat::Uint32);
    pass.draw_indexed(0..shape.count, 0, run.start as u32..run.end as u32);
}
/** Neighbours with the same part and material: one draw each. */
fn runs(places: &[Place]) -> Vec<std::ops::Range<usize>> {
    let mut from = 0;
    places
        .chunk_by(|a, b| (a.part, a.material) == (b.part, b.material))
        .map(|run| {
            from += run.len();
            from - run.len()..from
        })
        .collect()
}
