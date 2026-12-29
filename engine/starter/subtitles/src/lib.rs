//! What the voices of a film say or think, each in its colour, at the foot of the picture and
//! above whatever covers it.
mod abi;

use abi::{Input, Said};

/** `rrggbb` as shares of one. */
fn colour(hex: &str) -> [f32; 3] {
    let n = u32::from_str_radix(hex, 16).unwrap_or(0xff_ffff);
    [16, 8, 0].map(|by| (n >> by & 255) as f32 / 255.0)
}

fn say(i: &Input) -> Vec<Said> {
    let (now, fade) = (i.seconds(), i.param("fade").max(0.001));
    let rows: Vec<Vec<&str>> = i.text.lines().map(|l| l.split('\t').collect()).collect();
    let size = i.param("size").max(i.param("least") / i.param("picture_high").max(1.0));
    let foot = 1.0 - i.param("low").max(i.param("picture_covered") + 0.02);
    let mut all = Vec::new();
    for row in &rows {
        let ["line", who, start, long, words] = row[..] else { continue };
        let (start, long): (f32, f32) = (start.parse().unwrap_or(0.0), long.parse().unwrap_or(0.0));
        let there = ((now - start).min(start + long - now) / fade).clamp(0.0, 1.0);
        if there <= 0.0 {
            continue;
        }
        let voice = rows.iter().find(|v| v.len() == 4 && v[0] == "voice" && v[1] == who);
        let ([r, g, b], by) = voice.map_or(([1.0; 3], ""), |v| (colour(v[2]), v[3]));
        all.push(Said {
            text: words.to_string(),
            by: by.to_string(),
            place: [0.5, foot],
            anchor: [0.5, 1.0],
            size,
            wide: i.param("wide"),
            color: [r, g, b, there * there * (3.0 - 2.0 * there)],
            weight: i.param("weight"),
            lean: i.param("lean"),
            face: i.param("face"),
            ..Said::default()
        });
    }
    all
}
program!(say);
