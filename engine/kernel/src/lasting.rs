//! What a kernel keeps from picture to picture: the numbers of every copy in one buffer, and whether
//! its GPU is still there.
use std::sync::{Arc, Mutex};
use wgpu::BufferUsages as Is;

/** One buffer for all pictures. A new one for each, sixty times a second, is what a browser gave an
 * empty one for in the end, and the film stood still. */
pub struct Copies(wgpu::Buffer);
impl Copies {
    pub fn new(device: &wgpu::Device) -> Copies {
        Copies::of(device, 16 * 1024)
    }
    fn of(device: &wgpu::Device, size: u64) -> Copies {
        Copies(device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size,
            usage: Is::VERTEX | Is::COPY_DST,
            mapped_at_creation: false,
        }))
    }
    pub fn put(&mut self, device: &wgpu::Device, queue: &wgpu::Queue, bytes: &[u8]) -> wgpu::Buffer {
        let needs = bytes.len() as u64;
        if needs > self.0.size() {
            let before = std::mem::replace(self, Copies::of(device, needs.next_power_of_two()));
            before.0.destroy();
        }
        queue.write_buffer(&self.0, 0, bytes);
        self.0.clone()
    }
}

/** Why the browser took the GPU away, once it has. */
#[derive(Clone, Default)]
pub struct Lost(Arc<Mutex<Option<String>>>);
impl Lost {
    pub fn of(device: &wgpu::Device) -> Lost {
        let lost = Lost::default();
        let tell = lost.clone();
        device.set_device_lost_callback(move |why, says| {
            if let Ok(mut now) = tell.0.lock() {
                *now = Some(format!("{why:?}: {says}"));
            }
        });
        lost
    }
    pub fn why(&self) -> Option<String> {
        self.0.lock().ok().and_then(|now| now.clone())
    }
}
