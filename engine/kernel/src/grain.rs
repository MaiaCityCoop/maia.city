//! The numbers behind noise() (wgsl/table.wgsl), worked out once: a cube of them that repeats.
/** Its edge; wgsl/table.wgsl has it as 63. */
pub const SIDE: u32 = 64;

/** wgsl/surface.wgsl's chance(). */
fn chance(p: [u32; 3]) -> f32 {
    let mut q = p.map(|n| (n as f32 * 0.1031).fract());
    let more = q[0] * (q[2] + 31.32) + q[1] * (q[1] + 31.32) + q[2] * (q[0] + 31.32);
    q = q.map(|n| n + more);
    ((q[0] + q[1]) * q[2]).fract()
}
/** For each place its own number, the next in x, the next in y, and the next in both: one look
 * brings a whole side of the cube that noise is mixed in. */
pub fn table() -> Vec<u8> {
    let at = |x: u32, y: u32, z: u32| (chance([x % SIDE, y % SIDE, z]) * 255.0).round() as u8;
    let mut all = Vec::with_capacity((SIDE * SIDE * SIDE * 4) as usize);
    for z in 0..SIDE {
        for y in 0..SIDE {
            for x in 0..SIDE {
                all.extend([at(x, y, z), at(x + 1, y, z), at(x, y + 1, z), at(x + 1, y + 1, z)]);
            }
        }
    }
    all
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_table_is_even_and_repeats() {
        let t = table();
        assert_eq!(t.len(), 64 * 64 * 64 * 4);
        let of = |x: usize, y: usize, z: usize, n: usize| t[((z * 64 + y) * 64 + x) * 4 + n];
        assert_eq!(of(5, 9, 3, 1), of(6, 9, 3, 0));
        assert_eq!(of(5, 9, 3, 2), of(5, 10, 3, 0));
        assert_eq!(of(63, 63, 3, 3), of(0, 0, 3, 0));
        // Every tenth of the way from 0 to 1 comes about as often.
        let mut often = [0usize; 10];
        t.iter()
            .step_by(4)
            .for_each(|n| often[(*n as usize * 10 / 256).min(9)] += 1);
        let each = 64 * 64 * 64 / 10;
        assert!(often.iter().all(|n| n.abs_diff(each) < each / 10), "{often:?}");
    }
}
