use crate::abi::Part;

/** One side of a box, seen from outside. */
pub fn add(all: &mut Part, axis: usize, out: f32, size: f32) {
    let first = all.corners.len() as u32 / 8;
    for (u, v) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
        let (mut at, mut normal) = ([0.0; 3], [0.0; 3]);
        (at[axis], normal[axis]) = (out, out);
        (at[(axis + 1) % 3], at[(axis + 2) % 3]) = (u * out, v);
        all.corners.extend([at[0] * size / 2.0, (at[1] + 1.0) * size / 2.0, at[2] * size / 2.0]);
        all.corners.extend(normal);
        all.corners.extend([(u + 1.0) / 2.0, (v + 1.0) / 2.0]);
    }
    all.faces.extend([0, 1, 2, 0, 2, 3].map(|n| first + n));
}
