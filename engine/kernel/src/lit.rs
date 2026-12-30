//! A look's light, checked, and the same with one of its settings settled.
use crate::shader::{alone, checked, numbers, own_names, tokens, NOISE, SURFACE, TABLE};

pub const LIGHT: &str = include_str!("wgsl/light.wgsl");
pub const WORLD: &str = include_str!("wgsl/world.wgsl");
const LIT: &str = include_str!("wgsl/lit.wgsl");

/** Where a look says nothing, all of it takes the sun. */
pub const SUNNY: &str = "fn takes_sun(s: Lit, k: Look) -> bool { return true; }";
/** A look's light, checked, as it stands before every surface. */
pub struct Light {
    /** Before every surface, and before every pass, which may ask for the sky too. */
    pub lit: String,
    pub passes: String,
}
pub fn light(text: &str, names: &[String]) -> Result<Light, String> {
    let told = format!("{SURFACE}{NOISE}{}{LIGHT}", numbers("Look", names)?);
    let module = alone(&told, text, &["sky", "light"])?;
    let own = own_names(text, &module, &told, &["sky", "light", "takes_sun"]);
    let says = module
        .functions
        .iter()
        .any(|(_, f)| f.name.as_deref() == Some("takes_sun"));
    let sunny = if says { "" } else { SUNNY };
    let look = numbers("Look", names)?;
    let passes = format!("{look}{LIGHT}{own}\n{sunny}\n");
    Ok(Light {
        lit: format!("{passes}{WORLD}{LIT}"),
        passes,
    })
}
/** The kernel's own passes: what the sun sees, and the sky. */
pub fn own(light: &Light) -> Result<String, String> {
    checked(format!("{SURFACE}{TABLE}{}", light.lit))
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
    all.iter().try_for_each(|light| own(light).map(|_| ()))?;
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
    let mut out = said(number);
    let (mut rest, mut i) = (text, 0);
    while i < t.len() {
        // tokens() gives pieces of `text` itself: between two of them are spaces and comments.
        let from = t[i].as_ptr() as usize - rest.as_ptr() as usize;
        out.push_str(&rest[..from]);
        rest = &rest[from..];
        let read = given.contains(&t[i]) && t.get(i + 1) == Some(&".") && t.get(i + 2) == Some(&name);
        let own = i == 0 || t[i - 1] != ".";
        let last = if read && own { i + 2 } else { i };
        let end = t[last].as_ptr() as usize + t[last].len() - rest.as_ptr() as usize;
        out.push_str(if last > i { "kernel_settled()" } else { &rest[..end] });
        rest = &rest[end..];
        i = last + 1;
    }
    out + rest
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shader::{in_all, whole};
    const DAY: &str = "
fn sky(d: vec3f, rough: f32, strength: f32, k: Look) -> vec3f { return vec3f(1.0 / k . day, k.days, log(k.day)); }
// k.day in a comment
fn light(s: Lit, k: Look) -> vec3f { if (k.day > 0.0) { return s.color * k.day; } return sky(s.eye, 0.5, s.sky, k); }";
    const SURFACE: &str = "fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
        return SurfaceOut(vec3f(k.day), 0.5, 0.0, 0.0, p.normal); }";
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
        // A surface's own setting of that name stays its own, and each text is one the GPU takes.
        for text in in_all(SURFACE, &names(), &all).unwrap() {
            assert!(text.contains("vec3f(k.day), 0.5"));
            checked(text).unwrap_or_else(|e| panic!("{e}"));
        }
    }
    #[test]
    fn only_a_setting_stands_apart_and_nobody_takes_its_name() {
        assert_eq!(lights(DAY, &names(), "").unwrap().len(), 1);
        assert!(lights(DAY, &names(), "night").is_err());
        let sly = format!("{SURFACE}\nfn kernel_settled() -> f32 {{ return 9.0; }}");
        let all = lights(DAY, &names(), "day").unwrap();
        assert!(whole(&sly, &names(), &all[0]).is_err() && in_all(&sly, &names(), &all).is_err());
        // What a look makes of its settings for itself is not what it was given.
        let own = DAY.replace("if (k.day", "var m: Look = k; m.day = 2.0; if (m.day");
        assert!(lights(&own, &names(), "day").unwrap()[1].lit.contains("m.day = 2.0"));
    }
}
