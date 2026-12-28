//! A community surface is one pure function. It is read on its own first, where nothing but the
//! types and the noise exist, so it cannot name a texture, a buffer or another pass; then it is put
//! between the kernel's own text, and the whole is checked once more before the GPU sees it.
use naga::valid::{Capabilities, ValidationFlags, Validator};

const SURFACE: &str = include_str!("wgsl/surface.wgsl");
const LIGHT: &str = include_str!("wgsl/light.wgsl");
const SHADED: &str = include_str!("wgsl/shaded.wgsl");
/** The longest text and the most numbers a surface may have. */
const LONGEST: usize = 60_000;
const MOST: usize = 64;

/** The kernel's own passes, which need no surface. */
pub fn own() -> String {
    format!("{SURFACE}{LIGHT}")
}

fn params(names: &[String]) -> Result<String, String> {
    let plain = |n: &String| {
        n.starts_with(|c: char| c.is_ascii_lowercase())
            && n.chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
    };
    if names.len() > MOST || !names.iter().all(plain) {
        return Err("a setting's name is a-z, 0-9 and _, and there are at most 64".into());
    }
    let fields: String = names.iter().map(|n| format!("{n}: f32, ")).collect();
    // A uniform is never empty.
    Ok(format!("struct Params {{ {fields}none_: f32 }}\n"))
}

fn parse(text: &str) -> Result<naga::Module, String> {
    naga::front::wgsl::parse_str(text).map_err(|e| e.emit_to_string(text))
}

/** The whole shader for one surface, or what is wrong with it. */
pub fn whole(surface: &str, names: &[String]) -> Result<String, String> {
    if surface.len() > LONGEST {
        return Err(format!("a surface has at most {LONGEST} letters"));
    }
    let params = params(names)?;
    let alone = parse(&format!("{SURFACE}{params}{surface}"))?;
    if !alone.entry_points.is_empty() || !alone.global_variables.is_empty() {
        return Err("a surface has no entry points and no variables of its own outside its functions".into());
    }
    let has = |name: &str| alone.functions.iter().any(|(_, f)| f.name.as_deref() == Some(name));
    if !has("surface") {
        return Err("it needs fn surface(p: SurfaceIn, k: Params) -> SurfaceOut".into());
    }
    let all = format!("{SURFACE}{params}{surface}\n{LIGHT}{SHADED}");
    Validator::new(ValidationFlags::all(), Capabilities::empty())
        .validate(&parse(&all)?)
        .map_err(|e| e.emit_to_string(&all))?;
    Ok(all)
}

#[cfg(test)]
mod tests {
    use super::*;
    const OK: &str = "fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
        return SurfaceOut(vec3f(k.tone) * noise(p.place), 0.5, 0.0, 0.0, p.normal); }";
    fn with(text: &str) -> Result<String, String> {
        whole(text, &["tone".to_string()])
    }
    #[test]
    fn a_pure_function_is_taken() {
        assert!(with(OK).is_ok(), "{:?}", with(OK));
        assert!(naga::front::wgsl::parse_str(&own()).is_ok());
    }
    #[test]
    fn nothing_else_is() {
        assert!(with(&format!("{OK}\n@group(0) @binding(9) var t: texture_2d<f32>;")).is_err());
        assert!(with(&format!(
            "{OK}\n@fragment fn mine() -> @location(0) vec4f {{ return vec4f(1.0); }}"
        ))
        .is_err());
        assert!(with(&format!("{OK}\nvar<private> x: f32;")).is_err());
        // The kernel's light and shadow are not there for it.
        assert!(with(&OK.replace("noise(p.place)", "world.sky.x")).is_err());
        assert!(with("fn other() {}").is_err());
        assert!(whole(OK, &["tone: f32 } struct X { a".to_string()]).is_err());
    }
}
