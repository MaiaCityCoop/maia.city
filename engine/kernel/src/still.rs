//! What was drawn before and would be drawn just so again is left as it is.

/** What a picture shows, as one number: two that show the same have the same. */
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Shown(u64);
impl Shown {
    pub fn new(of: &impl bytemuck::Pod) -> Shown {
        let mut all = Shown(0x9e37_79b9_7f4a_7c15);
        all.also(of);
        all
    }
    pub fn also(&mut self, of: &impl bytemuck::Pod) {
        for four in bytemuck::bytes_of(of).chunks(4) {
            let mut word = [0; 4];
            word[..four.len()].copy_from_slice(four);
            let next = (self.0 ^ u64::from(u32::from_le_bytes(word))).wrapping_mul(0xbf58_476d_1ce4_e5b9);
            self.0 = next ^ (next >> 29);
        }
    }
}

/** The two halves of the sun's picture (tools.rs, SHADE_SIDE), as they were drawn last. */
#[derive(Default)]
pub struct Halves([Option<Shown>; 2]);
impl Halves {
    /** Which of them have to be drawn for this; none asks for nothing. */
    pub fn due(&mut self, now: [Option<Shown>; 2]) -> [bool; 2] {
        [0, 1].map(|n| {
            let due = now[n].is_some() && now[n] != self.0[n];
            if due {
                self.0[n] = now[n];
            }
            due
        })
    }
    pub fn forget(&mut self) {
        self.0 = [None; 2];
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn what_has_not_changed_is_not_drawn_again() {
        let mut halves = Halves::default();
        let [all, here, there] = [1.0f32, 2.0, 3.0].map(|n| Some(Shown::new(&n)));
        assert_eq!(halves.due([all, here]), [true, true]);
        assert_eq!(halves.due([all, here]), [false, false]);
        // Somebody walks: all that stands there stays as it is.
        assert_eq!(halves.due([all, there]), [false, true]);
        // From high above there is no piece of it, and after that the one before still holds.
        assert_eq!(halves.due([all, None]), [false, false]);
        assert_eq!(halves.due([all, there]), [false, false]);
        halves.forget();
        assert_eq!(halves.due([all, there]), [true, true]);
    }
    #[test]
    fn every_number_and_its_place_count() {
        let of = |n: [f32; 3]| Shown::new(&n);
        assert_eq!(of([1.0, 2.0, 3.0]), of([1.0, 2.0, 3.0]));
        assert_ne!(of([1.0, 2.0, 3.0]), of([2.0, 1.0, 3.0]));
        assert_ne!(of([1.0, 2.0, 0.0]), of([1.0, 2.0, -0.0]));
        let mut longer = of([1.0, 2.0, 3.0]);
        longer.also(&0u32);
        assert_ne!(longer, of([1.0, 2.0, 3.0]));
    }
}
