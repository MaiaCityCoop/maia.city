//! A look's light, checked, and the same with one of its settings settled.
use crate::shader::{alone, checked, numbers, own_names, tokens, FOLDED, NOISE, SURFACE, TABLE};

pub const LIGHT: &str = include_str!("wgsl/light.wgsl");
pub const WORLD: &str = include_str!("wgsl/world.wgsl");
const LIT: &str = include_str!("wgsl/lit.wgsl");

/** What a light may not ask for, and what stands for the one thing it may. */
const NEIGHBOURS: [&str; 8] = [
    "dpdx",
    "dpdy",
    "dpdxFine",
    "dpdyFine",
    "fwidthFine",
    "dpdxCoarse",
    "dpdyCoarse",
    "fwidthCoarse",
];
const TURNS: &str = "
var<private> kernel_turns: f32;
fn kernel_fwidth(of_: f32) -> f32 { return kernel_turns; }
";
/** A pass has only the look's sky, which lights nothing. */
const STILL: &str = "\nfn kernel_fwidth(of_: f32) -> f32 { return 0.0; }\n";

/** Where a look says nothing, all of it takes the sun. */
pub const SUNNY: &str = "fn takes_sun(s: Lit, k: Look) -> bool { return true; }";
/** A look's light, checked. */
pub struct Light {
    /** The whole shader that lights the picture. */
    pub lit: String,
    /** What stands before every pass, which may ask for the sky too. */
    pub passes: String,
}
pub fn light(text: &str, names: &[String]) -> Result<Light, String> {
    if let Some(d) = tokens(text).iter().find(|w| NEIGHBOURS.contains(w)) {
        return Err(format!("a light has no neighbour and no {d}, only fwidth (light.wgsl)"));
    }
    let told = format!("{SURFACE}{NOISE}{}{LIGHT}", numbers("Look", names)?);
    let module = alone(&told, text, &["sky", "light"])?;
    let own = own_names(text, &module, &told, &["sky", "light", "takes_sun"]);
    let own = read_as(&own, |t, i| (t[i] == "fwidth").then_some((i, "kernel_fwidth")));
    let says = module
        .functions
        .iter()
        .any(|(_, f)| f.name.as_deref() == Some("takes_sun"));
    let sunny = if says { "" } else { SUNNY };
    let look = numbers("Look", names)?;
    let with = |turns| format!("{look}{LIGHT}{turns}{own}\n{sunny}\n");
    Ok(Light {
        lit: checked(format!("{SURFACE}{TABLE}{}{WORLD}{FOLDED}{LIT}", with(TURNS)))?,
        passes: with(STILL),
    })
}

/** The light as it is, and where a setting stands apart also with it settled at 0 and at 1. A GPU
 * reserves room for all that a shader could do: a night that has no day in it costs less. */
pub fn lights(text: &str, names: &[String], apart: &str) -> Result<Vec<Light>, String> {
    let mut any = light(text, names)?;
    if apart.is_empty() {
        return Ok(vec![any]);
    }
    if !names.iter().any(|n| n == apart) {
        return Err(format!("{apart} stands apart and is no setting"));
    }
    let ends = ["0.0", "1.0"].map(|n| Light {
        lit: settled(&any.lit, apart, n),
        passes: settled(&any.passes, apart, n),
    });
    // The name is taken in the first too, so that no surface can have it.
    any.lit.push_str(&said("0.0"));
    let all: Vec<Light> = std::iter::once(any).chain(ends).collect();
    for light in &all {
        checked(light.lit.clone())?;
    }
    Ok(all)
}
/** A call and not the number itself: a browser refuses a text whose numbers alone come to no number. */
fn said(number: &str) -> String {
    format!("fn kernel_settled() -> f32 {{ return {number}; }}\n")
}
/** The text with that setting of every `k: Look` that a function is given read as this number. */
fn settled(text: &str, name: &str, number: &str) -> String {
    let t = tokens(text);
    let given: Vec<&str> = t
        .windows(4)
        .filter(|w| matches!(w[0], "(" | ",") && w[2] == ":" && w[3] == "Look")
        .map(|w| w[1])
        .collect();
    let read = |t: &[&str], i: usize| {
        let read = given.contains(&t[i]) && t.get(i + 1) == Some(&".") && t.get(i + 2) == Some(&name);
        (read && (i == 0 || t[i - 1] != ".")).then_some((i + 2, "kernel_settled()"))
    };
    said(number) + &read_as(text, read)
}
/** The text with other words where `other` says so: up to which word, and what stands there. */
fn read_as<'a>(text: &str, other: impl Fn(&[&str], usize) -> Option<(usize, &'a str)>) -> String {
    let t = tokens(text);
    let mut out = String::with_capacity(text.len());
    let (mut rest, mut i) = (text, 0);
    while i < t.len() {
        // tokens() gives pieces of `text` itself: between two of them are spaces and comments.
        let from = t[i].as_ptr() as usize - rest.as_ptr() as usize;
        out.push_str(&rest[..from]);
        rest = &rest[from..];
        let (last, said) = other(&t, i).map_or((i, None), |(last, said)| (last, Some(said)));
        let end = t[last].as_ptr() as usize + t[last].len() - rest.as_ptr() as usize;
        out.push_str(said.unwrap_or(&rest[..end]));
        rest = &rest[end..];
        i = last + 1;
    }
    out + rest
}

#[cfg(test)]
mod tests {
    use super::*;
    const DAY: &str = "
fn sky(d: vec3f, rough: f32, strength: f32, k: Look) -> vec3f { return vec3f(1.0 / k . day, k.days, log(k.day)); }
// k.day in a comment
fn light(s: Lit, k: Look) -> vec3f { if (k.day > 0.0) { return s.color * k.day; } return sky(s.eye, 0.5, s.sky, k); }";
    fn names() -> Vec<String> {
        ["day", "days"].map(String::from).to_vec()
    }
    #[test]
    fn a_setting_that_stands_apart_is_settled_at_both_ends() {
        let all = lights(DAY, &names(), "day").unwrap_or_else(|e| panic!("{e}"));
        assert_eq!(all.len(), 3);
        assert!(all[0].lit.contains("if (k.day > 0.0)"));
        for (light, number) in all[1..].iter().zip(["0.0", "1.0"]) {
            assert!(light.lit.contains(&said(number)));
            assert!(light
                .lit
                .contains("1.0 / kernel_settled(), k.days, log(kernel_settled())"));
            assert!(light.lit.contains("// k.day in a comment"));
        }
        // Each is one the GPU takes.
        for light in all {
            checked(light.lit).unwrap_or_else(|e| panic!("{e}"));
        }
    }
    #[test]
    fn a_light_has_one_derivative_and_no_neighbour() {
        let asks = |d: &str| {
            DAY.replace(
                "return s.color * k.day;",
                &format!("return s.color * {d}(s.far); // fwidth\n"),
            )
        };
        let made = light(&asks("fwidth"), &names()).unwrap_or_else(|e| panic!("{e}"));
        // In the light and before a pass alike: a GPU refuses a derivative where neighbours differ.
        for text in [&made.lit, &made.passes] {
            assert!(text.contains("s.color * kernel_fwidth(s.far); // fwidth"));
            assert!(!tokens(text).contains(&"fwidth"));
        }
        for wrong in NEIGHBOURS {
            assert!(light(&asks(wrong), &names()).is_err(), "{wrong}");
        }
    }
    #[test]
    fn what_the_light_reads_is_no_surface_and_no_program() {
        let text = light(DAY, &names()).unwrap().lit;
        assert!(text.contains("@fragment fn lit(") && !text.contains("k: Params"));
        let sly = DAY.replace("s.color * k.day", "s.color * textureLoad(fars, vec2i(0), 0).x");
        assert!(light(&sly, &names()).is_err());
    }
    #[test]
    fn the_light_looks_less_closely_the_farther_off_something_is() {
        let text = light(DAY, &names()).unwrap().lit;
        // Leaves that share a pixel are lit as one, turned as they are on average, and a shadow far off is looked at four times.
        for part in [
            "far > FAR_OFF",
            "mix(0.9, 0.0, off)",
            "normalize(bent)",
            "normalize(flat_)",
        ] {
            assert!(text.contains(part), "{part}");
        }
    }
    #[test]
    fn only_a_setting_stands_apart_and_nobody_takes_its_name() {
        assert_eq!(lights(DAY, &names(), "").unwrap().len(), 1);
        assert!(lights(DAY, &names(), "night").is_err());
        let sly = format!(
            "{DAY}
fn kernel_settled() -> f32 {{ return 9.0; }}"
        );
        let all = lights(&sly, &names(), "day");
        assert!(all.is_err() || all.unwrap()[1].lit.contains("fn look_kernel_settled"));
        // What a look makes of its settings for itself is not what it was given.
        let own = DAY.replace("if (k.day", "var m: Look = k; m.day = 2.0; if (m.day");
        assert!(lights(&own, &names(), "day").unwrap()[1].lit.contains("m.day = 2.0"));
    }
}
