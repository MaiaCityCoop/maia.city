//! How long each pass took, as the GPU itself says, where the browser lets it.
use crate::tools::buffer;
use std::{
    cell::{Cell, RefCell},
    rc::Rc,
};
use wgpu::BufferUsages as Is;

/** The sun's pass, the one that says what the surfaces are, the light's, and the most passes of a look. */
const MOST: u32 = 9;
const BYTES: u64 = MOST as u64 * 16;

struct Marks {
    set: wgpu::QuerySet,
    written: wgpu::Buffer,
    read: wgpu::Buffer,
    /** Nanoseconds in one step of the GPU's clock. */
    step: f32,
}
/** One picture is asked at a time: while its answer is on the way, the others are not measured. */
pub struct Clock {
    marks: Option<Marks>,
    state: Rc<RefCell<(bool, Vec<f32>)>>,
    /** Which passes this picture has, a bit for each: of the others an old time is still there. */
    has: Cell<u32>,
}
impl Clock {
    pub const WANTS: wgpu::Features = wgpu::Features::TIMESTAMP_QUERY;
    pub fn new(device: &wgpu::Device, queue: &wgpu::Queue) -> Clock {
        let marks = device.features().contains(Clock::WANTS).then(|| Marks {
            set: device.create_query_set(&wgpu::QuerySetDescriptor {
                label: None,
                ty: wgpu::QueryType::Timestamp,
                count: MOST * 2,
            }),
            written: buffer(device, &[0; BYTES as usize], Is::QUERY_RESOLVE | Is::COPY_SRC),
            read: buffer(device, &[0; BYTES as usize], Is::MAP_READ | Is::COPY_DST),
            step: queue.get_timestamp_period(),
        });
        Clock {
            marks,
            state: Default::default(),
            has: Cell::new(0),
        }
    }
    fn free(&self) -> Option<&Marks> {
        self.marks.as_ref().filter(|_| !self.state.borrow().0)
    }
    /** What pass `n` of this picture writes, if it is measured. */
    pub fn of(&self, n: usize) -> Option<wgpu::RenderPassTimestampWrites<'_>> {
        self.has.set(self.has.get() | 1 << n);
        let n = n as u32 * 2;
        self.free().map(|m| wgpu::RenderPassTimestampWrites {
            query_set: &m.set,
            beginning_of_pass_write_index: Some(n),
            end_of_pass_write_index: Some(n + 1),
        })
    }
    pub fn end(&self, encoder: &mut wgpu::CommandEncoder) {
        if let Some(m) = self.free() {
            encoder.resolve_query_set(&m.set, 0..MOST * 2, &m.written, 0);
            encoder.copy_buffer_to_buffer(&m.written, 0, &m.read, 0, BYTES);
        }
    }
    /** Once the picture is with the GPU. */
    pub fn ask(&self) {
        let has = self.has.take();
        let Some(m) = self.free() else { return };
        self.state.borrow_mut().0 = true;
        let (tell, told) = futures_channel::oneshot::channel();
        m.read.slice(..).map_async(wgpu::MapMode::Read, move |r| {
            let _ = tell.send(r.is_ok());
        });
        let (read, step, state) = (m.read.clone(), m.step, self.state.clone());
        wasm_bindgen_futures::spawn_local(async move {
            if told.await != Ok(true) {
                return;
            }
            if let Ok(bytes) = read.slice(..).get_mapped_range() {
                let all: Vec<u64> = bytes.chunks_exact(8).map(bytemuck::pod_read_unaligned).collect();
                let took = |p: &[u64]| p[1].saturating_sub(p[0]) as f32 * step / 1e6;
                let passes = all.chunks_exact(2).enumerate();
                state.borrow_mut().1 = passes
                    .map(|(n, p)| if has >> n & 1 == 1 { took(p) } else { 0.0 })
                    .collect();
            }
            read.unmap();
            state.borrow_mut().0 = false;
        });
    }
    /** The last answer, once. */
    pub fn take(&self) -> Vec<f32> {
        std::mem::take(&mut self.state.borrow_mut().1)
    }
}
