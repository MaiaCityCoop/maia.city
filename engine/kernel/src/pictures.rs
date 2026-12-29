//! The photographs of a look: as many as it names, all in one size, each with its smaller copies, so
//! that one far away does not shimmer. The page makes the copies (tools.rs puts them on the GPU).

/** The most a look may name, and the longest side of one: every device has room for this. */
const MOST: u32 = 4;
const LONGEST: u32 = 8192;

/** How often a picture can be halved until one pixel is left, itself counted too. */
pub fn halves(size: [u32; 2]) -> u32 {
    size[0].max(size[1]).max(1).ilog2() + 1
}
/** The size of the copy that is halved so many times. */
pub fn halved(size: [u32; 2], times: u32) -> [u32; 2] {
    size.map(|n| (n >> times).max(1))
}
pub fn check(size: [u32; 2], many: u32) -> Result<(), String> {
    if many == 0 || many > MOST || size.contains(&0) || size[0].max(size[1]) > LONGEST {
        return Err(format!(
            "a look has at most {MOST} pictures, none longer than {LONGEST} pixels"
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_picture_has_copies_down_to_one_pixel() {
        assert_eq!(halves([1, 1]), 1);
        assert_eq!(halves([4096, 2048]), 13);
        assert_eq!(halved([4096, 2048], 1), [2048, 1024]);
        assert_eq!(halved([4096, 2048], 12), [1, 1]);
    }
    #[test]
    fn a_look_has_only_so_many() {
        assert!(check([4096, 2048], 2).is_ok());
        for (size, many) in [([4096, 2048], 5), ([4096, 2048], 0), ([9000, 10], 1), ([0, 10], 1)] {
            assert!(check(size, many).is_err(), "{size:?} {many}");
        }
    }
}
