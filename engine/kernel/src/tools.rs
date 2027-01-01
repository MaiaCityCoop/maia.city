//! What gpu.rs and look.rs make on the device: pipelines, pictures, buffers, layouts.
use crate::facts::FACTS;
use crate::grain;
use crate::shader;
use crate::shape::Copy1;
use std::cell::OnceCell;
use wgpu::util::DeviceExt;

/** The light with its distance, and what passes may know of a surface (wgsl/lit.wgsl, Kept). */
pub const KEPT: [wgpu::TextureFormat; 2] = [wgpu::TextureFormat::Rgba16Float, wgpu::TextureFormat::Rgb10a2Unorm];
pub const DEPTH: wgpu::TextureFormat = wgpu::TextureFormat::Depth32Float;
/** What the sun sees: written whole for every picture, so small. It is read softly, five pixels wide. */
pub const SHADE: wgpu::TextureFormat = wgpu::TextureFormat::Depth16Unorm;
/** Its height; it is two such squares beside each other: all, and what the camera is close to. */
pub const SHADE_SIDE: u32 = 2048;
/** How often each pixel of the world is looked at. */
pub const SAMPLES: u32 = 4;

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
pub struct Pass<'a> {
    pub text: &'a str,
    pub vertex: &'a str,
    /** Its function and what it writes; none: only how far away things are. */
    pub fragment: Option<(&'a str, &'a [wgpu::TextureFormat])>,
    /** Shapes in the world, or one triangle over the whole picture. */
    pub shapes: Option<Sides>,
    /** Whether it stands in the world, with a distance. */
    pub deep: bool,
    pub groups: &'a [Option<&'a wgpu::BindGroupLayout>],
    pub turn: Turn,
}
/** What has parts cut out of it is drawn twice: only its distance first, and then lit where that is
 * what one sees. A GPU can hide what lies behind something, before it is worked out, only if that has
 * no holes; so each pixel is lit once, however many leaves hang behind each other. */
#[derive(Clone, Copy, PartialEq)]
pub enum Turn {
    Only,
    Outline,
    Filled,
}
pub const TURNS: [Turn; 3] = [Turn::Only, Turn::Outline, Turn::Filled];
/** What of a shape is drawn: what is closed shows its outside only, what is open both its sides. */
#[derive(Clone, Copy)]
pub enum Sides {
    Outside,
    Both,
}
/** How a surface is drawn on one kind of shape: whole, or its outline first. */
struct Ways {
    whole: wgpu::RenderPipeline,
    outline: Option<wgpu::RenderPipeline>,
}
/** How a surface is drawn. A GPU works on each way for a good part of a second, so it is made when a
 * shape first asks for it. */
#[derive(Default)]
pub struct Drawn([OnceCell<Ways>; 2]);
impl Ways {
    fn new(device: &wgpu::Device, groups: &[Option<&wgpu::BindGroupLayout>], text: &str, sides: Sides) -> Ways {
        let of = |text, fragment, turn| {
            let (vertex, fragment) = ("corner", Some((fragment, &FACTS[..])));
            pipeline(
                device,
                Pass {
                    text,
                    vertex,
                    fragment,
                    shapes: Some(sides),
                    deep: true,
                    groups,
                    turn,
                },
            )
        };
        match shader::uncut(text) {
            None => Ways {
                whole: of(text, "shaded", Turn::Only),
                outline: None,
            },
            Some(filled) => Ways {
                whole: of(&filled, "shaded", Turn::Filled),
                outline: Some(of(text, "kernel_outline", Turn::Outline)),
            },
        }
    }
}
impl Drawn {
    /** What it does in this turn, if anything. */
    pub fn at(
        &self,
        device: &wgpu::Device,
        groups: &[Option<&wgpu::BindGroupLayout>],
        text: &str,
        (turn, sides): (Turn, Sides),
    ) -> Option<&wgpu::RenderPipeline> {
        let ways = self.0[sides as usize].get_or_init(|| Ways::new(device, groups, text, sides));
        match turn {
            Turn::Outline => ways.outline.as_ref(),
            _ => Some(&ways.whole).filter(|_| (turn == Turn::Only) == ways.outline.is_none()),
        }
    }
}
pub fn pipeline(device: &wgpu::Device, p: Pass) -> wgpu::RenderPipeline {
    let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some(p.vertex),
        source: wgpu::ShaderSource::Wgsl(p.text.into()),
    });
    let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: None,
        bind_group_layouts: p.groups,
        immediate_size: 0,
    });
    let targets: Vec<_> = p
        .fragment
        .map_or(&[][..], |(_, formats)| formats)
        .iter()
        .map(|format| {
            let none = p.turn == Turn::Outline;
            let write_mask = if none {
                wgpu::ColorWrites::empty()
            } else {
                wgpu::ColorWrites::ALL
            };
            Some(wgpu::ColorTargetState {
                write_mask,
                ..(*format).into()
            })
        })
        .collect();
    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some(p.vertex),
        layout: Some(&layout),
        vertex: wgpu::VertexState {
            module: &module,
            entry_point: Some(p.vertex),
            compilation_options: Default::default(),
            buffers: if p.shapes.is_some() {
                &[Some(CORNER), Some(COPY)]
            } else {
                &[]
            },
        },
        primitive: wgpu::PrimitiveState {
            cull_mode: matches!(p.shapes, Some(Sides::Outside)).then_some(wgpu::Face::Back),
            ..Default::default()
        },
        depth_stencil: p.deep.then(|| wgpu::DepthStencilState {
            format: if p.fragment.is_none() { SHADE } else { DEPTH },
            depth_write_enabled: Some(p.shapes.is_some() && p.turn != Turn::Filled),
            depth_compare: Some(if p.turn == Turn::Filled {
                wgpu::CompareFunction::Equal
            } else {
                wgpu::CompareFunction::LessEqual
            }),
            stencil: Default::default(),
            bias: wgpu::DepthBiasState {
                constant: 0,
                slope_scale: if p.fragment.is_none() { 2.0 } else { 0.0 },
                clamp: 0.0,
            },
        }),
        multisample: wgpu::MultisampleState {
            count: if p.deep && p.fragment.is_some() { SAMPLES } else { 1 },
            ..Default::default()
        },
        fragment: p.fragment.as_ref().map(|(name, _)| wgpu::FragmentState {
            module: &module,
            entry_point: Some(name),
            compilation_options: Default::default(),
            targets: &targets,
        }),
        multiview_mask: None,
        cache: None,
    })
}

/** Whether this browser can keep the distances on the GPU's own tiles only: a phone then needs no
 * memory for them, some 33 MB at 1080 lines. */
fn on_tiles() -> bool {
    let of = |on: &js_sys::Object, name: &str| js_sys::Reflect::get(on, &name.into()).unwrap_or_default();
    let usages = js_sys::Object::from(of(&js_sys::global(), "GPUTextureUsage"));
    of(&usages, "TRANSIENT_ATTACHMENT").as_f64() == Some(f64::from(wgpu::TextureUsages::TRANSIENT_ATTACHMENT.bits()))
}

pub fn picture(device: &wgpu::Device, size: [u32; 2], format: wgpu::TextureFormat, samples: u32) -> wgpu::TextureView {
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
            | if format != DEPTH {
                wgpu::TextureUsages::TEXTURE_BINDING
            } else if on_tiles() {
                wgpu::TextureUsages::TRANSIENT_ATTACHMENT
            } else {
                wgpu::TextureUsages::empty()
            },
        view_formats: &[],
        texture_binding_view_dimension: None,
    });
    texture.create_view(&Default::default())
}
/** The numbers of noise(), for every surface (grain.rs). */
pub fn noise_table(device: &wgpu::Device, queue: &wgpu::Queue) -> wgpu::TextureView {
    let size = wgpu::Extent3d {
        width: grain::SIDE,
        height: grain::SIDE,
        depth_or_array_layers: grain::SIDE,
    };
    let given = wgpu::TextureDescriptor {
        label: None,
        size,
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D3,
        format: wgpu::TextureFormat::Rgba8Unorm,
        usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
        view_formats: &[],
        texture_binding_view_dimension: None,
    };
    let order = wgpu::util::TextureDataOrder::LayerMajor;
    let made = device.create_texture_with_data(queue, &given, order, &grain::table());
    made.create_view(&Default::default())
}
pub const NOISE_TABLE: wgpu::BindingType = wgpu::BindingType::Texture {
    sample_type: wgpu::TextureSampleType::Float { filterable: false },
    view_dimension: wgpu::TextureViewDimension::D3,
    multisampled: false,
};
pub fn buffer(device: &wgpu::Device, bytes: &[u8], usage: wgpu::BufferUsages) -> wgpu::Buffer {
    device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: None,
        contents: bytes,
        usage,
    })
}
pub fn entry(binding: u32, ty: wgpu::BindingType) -> wgpu::BindGroupLayoutEntry {
    let visibility = wgpu::ShaderStages::VERTEX_FRAGMENT;
    wgpu::BindGroupLayoutEntry {
        binding,
        visibility,
        ty,
        count: None,
    }
}
pub fn layout(device: &wgpu::Device, entries: &[wgpu::BindGroupLayoutEntry]) -> wgpu::BindGroupLayout {
    device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: None, entries })
}
pub const UNIFORM: wgpu::BindingType = wgpu::BindingType::Buffer {
    ty: wgpu::BufferBindingType::Uniform,
    has_dynamic_offset: false,
    min_binding_size: None,
};
pub const IS_UNIFORM: wgpu::BufferUsages = wgpu::BufferUsages::UNIFORM.union(wgpu::BufferUsages::COPY_DST);

/** What the sun sees, and a piece of that, larger. */
/** For all and for the piece that is close, each for what is closed and for what is open. */
pub fn shades(device: &wgpu::Device, bare: &wgpu::BindGroupLayout) -> [[wgpu::RenderPipeline; 2]; 2] {
    let text = shader::seen_by_sun();
    ["corner_shade", "corner_near"].map(|vertex| {
        [Sides::Outside, Sides::Both].map(|sides| {
            let pass = Pass {
                text: &text,
                vertex,
                fragment: None,
                shapes: Some(sides),
                deep: true,
                groups: &[Some(bare)],
                turn: Turn::Only,
            };
            pipeline(device, pass)
        })
    })
}
pub fn cleared(view: &wgpu::TextureView, store: wgpu::StoreOp) -> wgpu::RenderPassDepthStencilAttachment<'_> {
    wgpu::RenderPassDepthStencilAttachment {
        view,
        depth_ops: Some(wgpu::Operations {
            load: wgpu::LoadOp::Clear(1.0),
            store,
        }),
        stencil_ops: None,
    }
}
/** What every surface reads: for the sun's own pass, where the sun's picture cannot be read yet,
 * and for ours. */
pub fn groups(
    device: &wgpu::Device,
    [bare, whole]: [&wgpu::BindGroupLayout; 2],
    world: &wgpu::Buffer,
    shade: &wgpu::TextureView,
    sampler: &wgpu::Sampler,
    numbers: &wgpu::Buffer,
    noise: &wgpu::TextureView,
) -> [wgpu::BindGroup; 2] {
    let all = [
        world.as_entire_binding(),
        wgpu::BindingResource::TextureView(shade),
        wgpu::BindingResource::Sampler(sampler),
        numbers.as_entire_binding(),
        wgpu::BindingResource::TextureView(noise),
    ];
    let bound: Vec<_> = (0..)
        .zip(all)
        .map(|(binding, resource)| wgpu::BindGroupEntry { binding, resource })
        .collect();
    let group = |layout, entries| {
        device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout,
            entries,
        })
    };
    [group(bare, &bound[..1]), group(whole, &bound)]
}
