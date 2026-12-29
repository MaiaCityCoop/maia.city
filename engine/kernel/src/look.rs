//! A look: the light that every surface is seen in, and the passes that make the picture of it. Both
//! are a program's text (shader.rs checks it); without one the kernel has a plain look of its own.
use crate::shader::{self, Light, MOST};
use crate::time::Clock;
use crate::tools::{all_pictures, buffer, entry, layout, picture, pipeline, room, Pass, IS_UNIFORM, PICTURES, UNIFORM};

const PLAIN: [&str; 2] = [include_str!("plain/light.wgsl"), include_str!("plain/finish.wgsl")];
/** The most passes, the last of which is what is shown; what each before it writes. */
const PASSES: usize = 6;
const BETWEEN: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;

/** A look as it comes: `scales` and `levels` have one number for each pass. */
#[derive(Clone, PartialEq)]
pub struct Given {
    pub light: String,
    pub names: Vec<String>,
    pub values: Vec<f32>,
    pub passes: Vec<String>,
    pub scales: Vec<f32>,
    pub levels: Vec<u32>,
}
impl Given {
    fn plain() -> Given {
        Given {
            light: PLAIN[0].into(),
            names: vec![],
            values: vec![],
            passes: vec![PLAIN[1].into()],
            scales: vec![1.0],
            levels: vec![0],
        }
    }
    fn check(&self) -> Result<(), String> {
        let n = self.passes.len();
        if n == 0 || n > PASSES || self.scales.len() != n || self.levels.len() != n {
            return Err(format!(
                "a look has 1 to {PASSES} passes, each with its size and its level"
            ));
        }
        if self.scales[n - 1] != 1.0 || self.levels[n - 1] != 0 {
            return Err("the last pass is what is shown: its size is 1 and its level 0".into());
        }
        if !self.scales.iter().all(|s| (0.1..=1.0).contains(s)) {
            return Err("a pass is a tenth of the picture to all of it".into());
        }
        if self.names.len() != self.values.len() || !self.values.iter().all(|v| v.is_finite()) {
            return Err("every setting needs one number".into());
        }
        Ok(())
    }
    /** Its settings in the one size that the buffer has. */
    fn numbers(&self) -> Vec<f32> {
        let mut all = self.values.clone();
        all.resize(MOST + 4, 0.0);
        all
    }
}

pub struct Look {
    pub light: Light,
    /** Its settings, for the light and for every pass. */
    pub numbers: wgpu::Buffer,
    given: Given,
    pipelines: Vec<wgpu::RenderPipeline>,
    format: wgpu::TextureFormat,
    layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    /** What a pass reads in place of one that has not been drawn: zeros. */
    blank: wgpu::TextureView,
    /** The photographs a pass may read; one black pixel until there are some. */
    pictures: wgpu::TextureView,
    size: [u32; 2],
    made: Vec<wgpu::TextureView>,
    /** By level: a pass left out reads as blank. Empty until they are asked for. */
    groups: Vec<Vec<wgpu::BindGroup>>,
}

type Seen = [wgpu::TextureView; 2];

impl Look {
    pub fn plain(device: &wgpu::Device, format: wgpu::TextureFormat, world: &wgpu::Buffer, seen: &Seen) -> Look {
        let read = wgpu::BindingType::Texture {
            sample_type: wgpu::TextureSampleType::Float { filterable: true },
            view_dimension: wgpu::TextureViewDimension::D2,
            multisampled: false,
        };
        let sampled = wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering);
        let mut entries = vec![entry(0, UNIFORM), entry(1, UNIFORM), entry(2, sampled)];
        entries.extend((3..5 + PASSES as u32 - 1).map(|n| entry(n, read)));
        entries.push(entry(5 + PASSES as u32 - 1, PICTURES));
        let given = Given::plain();
        let numbers = buffer(device, bytemuck::cast_slice(&given.numbers()), IS_UNIFORM);
        let mut look = Look {
            light: shader::light(&given.light, &[]).expect("the kernel's own light"),
            numbers,
            pipelines: Vec::new(),
            format,
            layout: layout(device, &entries),
            sampler: device.create_sampler(&wgpu::SamplerDescriptor {
                mag_filter: wgpu::FilterMode::Linear,
                min_filter: wgpu::FilterMode::Linear,
                mipmap_filter: wgpu::MipmapFilterMode::Linear,
                ..Default::default()
            }),
            blank: picture(device, [1, 1], BETWEEN, 1),
            pictures: all_pictures(&room(device, [1, 1], 1)),
            size: [1, 1],
            made: Vec::new(),
            groups: Vec::new(),
            given,
        };
        look.pipelines = look
            .passes(device, &look.given, &look.light)
            .expect("the kernel's own finish");
        look.resize(device, [1, 1], world, seen);
        look
    }

    fn passes(&self, device: &wgpu::Device, given: &Given, light: &Light) -> Result<Vec<wgpu::RenderPipeline>, String> {
        let texts = given.passes.iter().zip(&given.scales);
        let texts = texts.map(|(text, scale)| shader::pass(text, light, *scale));
        let texts = texts.collect::<Result<Vec<_>, _>>()?;
        let last = texts.len() - 1;
        let made = texts.iter().enumerate().map(|(i, text)| {
            let writes = if i == last {
                ("last", &[self.format])
            } else {
                ("between", &[BETWEEN])
            };
            let pass = Pass {
                text,
                vertex: "whole",
                fragment: Some((writes.0, writes.1)),
                shapes: false,
                deep: false,
                groups: &[Some(&self.layout)],
            };
            pipeline(device, pass)
        });
        Ok(made.collect())
    }

    /** The look that is asked for, or none when only its settings differ. write() then sends them. */
    pub fn next(
        &mut self,
        device: &wgpu::Device,
        given: Given,
        world: &wgpu::Buffer,
        seen: &Seen,
    ) -> Result<Option<Look>, String> {
        let given = if given.light.is_empty() { Given::plain() } else { given };
        given.check()?;
        let same = Given {
            values: self.given.values.clone(),
            ..given.clone()
        } == self.given;
        if same {
            self.given = given;
            return Ok(None);
        }
        let light = shader::light(&given.light, &given.names)?;
        let pipelines = self.passes(device, &given, &light)?;
        let mut next = Look {
            light,
            numbers: self.numbers.clone(),
            given,
            pipelines,
            format: self.format,
            layout: self.layout.clone(),
            sampler: self.sampler.clone(),
            blank: self.blank.clone(),
            pictures: self.pictures.clone(),
            size: self.size,
            made: Vec::new(),
            groups: Vec::new(),
        };
        next.resize(device, self.size, world, seen);
        Ok(Some(next))
    }

    /** Its settings, to the light and every pass. */
    pub fn write(&self, queue: &wgpu::Queue) {
        queue.write_buffer(&self.numbers, 0, bytemuck::cast_slice(&self.given.numbers()));
    }

    /** Other numbers for the settings it has. */
    pub fn tune(&mut self, queue: &wgpu::Queue, values: &[f32]) -> Result<(), String> {
        if values.len() != self.given.names.len() || !values.iter().all(|v| v.is_finite()) {
            return Err("every setting needs one number".into());
        }
        self.given.values = values.to_vec();
        self.write(queue);
        Ok(())
    }

    /** Other photographs, for every pass. */
    pub fn pictures(&mut self, device: &wgpu::Device, all: wgpu::TextureView, world: &wgpu::Buffer, seen: &Seen) {
        self.pictures = all;
        self.resize(device, self.size, world, seen);
    }

    pub fn resize(&mut self, device: &wgpu::Device, size: [u32; 2], world: &wgpu::Buffer, seen: &Seen) {
        self.size = size;
        let between = &self.given.scales[..self.given.scales.len() - 1];
        self.made = between
            .iter()
            .map(|s| picture(device, size.map(|n| ((n as f32 * s) as u32).max(1)), BETWEEN, 1))
            .collect();
        let most = self.given.levels.iter().copied().max().unwrap_or(0);
        self.groups = (0..=most)
            .map(|level| {
                (0..self.pipelines.len())
                    .map(|n| self.group(device, n, level, world, seen))
                    .collect()
            })
            .collect();
    }

    /** What pass `n` reads: the scene, and the passes before it that are drawn at this level. */
    fn group(&self, device: &wgpu::Device, n: usize, level: u32, world: &wgpu::Buffer, seen: &Seen) -> wgpu::BindGroup {
        let mut all = vec![
            world.as_entire_binding(),
            self.numbers.as_entire_binding(),
            wgpu::BindingResource::Sampler(&self.sampler),
        ];
        all.extend(seen.iter().map(wgpu::BindingResource::TextureView));
        all.extend((0..PASSES - 1).map(|i| {
            let there = i < n && self.given.levels[i] <= level;
            wgpu::BindingResource::TextureView(if there { &self.made[i] } else { &self.blank })
        }));
        all.push(wgpu::BindingResource::TextureView(&self.pictures));
        let entries: Vec<_> = (0..)
            .zip(all)
            .map(|(binding, resource)| wgpu::BindGroupEntry { binding, resource })
            .collect();
        device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &self.layout,
            entries: &entries,
        })
    }

    pub fn draw(&self, encoder: &mut wgpu::CommandEncoder, shown: &wgpu::TextureView, level: u32, clock: &Clock) {
        let level = level.min(self.groups.len() as u32 - 1);
        for (n, pipeline) in self.pipelines.iter().enumerate() {
            if self.given.levels[n] > level {
                continue;
            }
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: self.made.get(n).unwrap_or(shown),
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                timestamp_writes: clock.of(n + 2),
                ..Default::default()
            });
            pass.set_pipeline(pipeline);
            pass.set_bind_group(0, &self.groups[level as usize][n], &[]);
            pass.draw(0..3, 0..1);
        }
    }
}
