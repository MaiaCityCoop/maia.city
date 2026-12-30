//! What a community may write in WGSL: surfaces, and looks (a light and passes). Each is pure
//! functions. It is read on its own first, where nothing but what it is told exists, so it cannot
//! name a texture, a buffer or another pass; its loops are counted; then it is put between the
//! kernel's own text, and the whole is checked once more before the GPU sees it.
use naga::valid::{Capabilities, ValidationFlags, Validator};
use naga::{Block, Expression, Function, Handle, LocalVariable, Module, Statement};

const SURFACE: &str = include_str!("wgsl/surface.wgsl");
/** noise(): worked out, where a text is read on its own and in a pass, and from a table in the world. */
const NOISE: &str = include_str!("wgsl/noise.wgsl");
const TABLE: &str = include_str!("wgsl/table.wgsl");
const LIGHT: &str = include_str!("wgsl/light.wgsl");
const WORLD: &str = include_str!("wgsl/world.wgsl");
const LIT: &str = include_str!("wgsl/lit.wgsl");
const SHADED: &str = include_str!("wgsl/shaded.wgsl");
const AT: &str = include_str!("wgsl/at.wgsl");
const PASS: &str = include_str!("wgsl/pass.wgsl");
/** What a pass may call, with nothing behind it: enough to read a pass on its own. */
const CALLS: &str = "
fn color_at(uv: vec2f) -> vec3f { return vec3f(uv, 0.0); }
fn far_at(uv: vec2f) -> f32 { return uv.x; }
fn normal_at(uv: vec2f) -> vec3f { return vec3f(uv, 0.0); }
fn rough_at(uv: vec2f) -> f32 { return uv.x; }
fn metal_at(uv: vec2f) -> f32 { return uv.x; }
fn made(n: i32, uv: vec2f) -> vec4f { return vec4f(uv, 0.0, f32(n)); }
fn way_at(uv: vec2f) -> vec3f { return vec3f(uv, 0.0); }
fn place_at(uv: vec2f) -> vec3f { return vec3f(uv, 0.0); }
fn seen_from(place: vec3f) -> vec3f { return place; }
fn eye_place() -> vec3f { return vec3f(0.0); }
fn focus() -> f32 { return 1.0; }
fn sky_strength() -> f32 { return 1.0; }
fn second() -> f32 { return 0.0; }
";
/** The longest text, the most numbers, the most rounds of one loop, the most steps for a pixel. */
const LONGEST: usize = 60_000;
pub const MOST: usize = 64;
const ROUNDS: u64 = 64;
const STEPS: u64 = 20_000;

fn numbers(kind: &str, names: &[String]) -> Result<String, String> {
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
    Ok(format!("struct {kind} {{ {fields}none_: f32 }}\n"))
}

fn parse(text: &str) -> Result<Module, String> {
    naga::front::wgsl::parse_str(text).map_err(|e| e.emit_to_string(text))
}

/** The text's words and signs, without comments and spaces. */
fn tokens(text: &str) -> Vec<&str> {
    let bytes = text.as_bytes();
    let word = |c: u8| c.is_ascii_alphanumeric() || c == b'_' || c >= 128;
    let (mut all, mut i) = (Vec::new(), 0);
    while i < bytes.len() {
        let from = i;
        if text[i..].starts_with("//") {
            i += text[i..].find('\n').unwrap_or(text.len() - i);
        } else if bytes[i].is_ascii_whitespace() {
            i += 1;
        } else {
            i += if word(bytes[i]) {
                bytes[i..].iter().take_while(|&&c| word(c)).count()
            } else {
                1
            };
            all.push(&text[from..i]);
        }
    }
    all
}

/** Every loop is `for (var i = 0; i < 24; i++)` with at most 64 rounds, and (counts_alone) nothing in
 * it changes i: a GPU cannot be stopped once it is in a loop without an end. */
fn loops_end(text: &str) -> Result<u64, String> {
    let mut longest = 1;
    if text.contains("/*") {
        return Err("write comments as // only".into());
    }
    let t = tokens(text);
    if t.iter().any(|w| matches!(*w, "loop" | "while" | "continuing")) {
        return Err("a loop is written as for (var i = 0; i < 24; i++)".into());
    }
    for at in (0..t.len()).filter(|&n| t[n] == "for") {
        let Some(&[_, _, _, i, _, from, _, _, _, most, _, _, _, _, _]) =
            t.get(at..at + 15).and_then(|s| <&[&str; 15]>::try_from(s).ok())
        else {
            return Err("a loop is written as for (var i = 0; i < 24; i++)".into());
        };
        let want = [
            "for", "(", "var", i, "=", from, ";", i, "<", most, ";", i, "+", "+", ")",
        ];
        let rounds = most.parse::<u64>().ok().filter(|n| *n <= ROUNDS);
        longest = longest.max(rounds.unwrap_or(ROUNDS));
        if t[at..at + 15] != want || from.parse::<u32>().is_err() || rounds.is_none() {
            return Err(format!(
                "a loop is written as for (var i = 0; i < 24; i++), at most {ROUNDS} rounds"
            ));
        }
    }
    Ok(longest)
}

/** The variables that this block writes, or hands to a function that may. */
fn written(f: &Function, block: &Block, all: &mut Vec<Handle<LocalVariable>>) {
    let mut note = |e: Handle<Expression>| {
        if let Expression::LocalVariable(v) = f.expressions[e] {
            all.push(v);
        }
    };
    let mut within: Vec<&Block> = Vec::new();
    for s in block.iter() {
        match s {
            Statement::Store { pointer, .. } => note(*pointer),
            Statement::Call { arguments, .. } => arguments.iter().for_each(|a| note(*a)),
            Statement::Block(b) => within.push(b),
            Statement::If { accept, reject, .. } => within.extend([accept, reject]),
            Statement::Switch { cases, .. } => within.extend(cases.iter().map(|c| &c.body)),
            Statement::Loop { body, continuing, .. } => within.extend([body, continuing]),
            _ => {}
        }
    }
    within.into_iter().for_each(|b| written(f, b, all));
}
/** Whether what a loop counts by is changed by nothing but its own i++. */
fn counts_alone(f: &Function, block: &Block) -> bool {
    block.iter().all(|s| match s {
        Statement::Block(b) => counts_alone(f, b),
        Statement::If { accept, reject, .. } => counts_alone(f, accept) && counts_alone(f, reject),
        Statement::Switch { cases, .. } => cases.iter().all(|c| counts_alone(f, &c.body)),
        Statement::Loop { body, continuing, .. } => {
            let (mut inside, mut by) = (Vec::new(), Vec::new());
            written(f, body, &mut inside);
            written(f, continuing, &mut by);
            by.len() == 1 && !inside.contains(&by[0]) && counts_alone(f, body)
        }
        _ => true,
    })
}

/** At most how many steps a function takes, each loop as if it went `rounds` times. */
fn steps(block: &Block, known: &[u64], rounds: u64) -> u64 {
    let inner = |b: &Block| steps(b, known, rounds);
    block.iter().fold(0u64, |n, s| {
        n.saturating_add(match s {
            Statement::Block(b) => inner(b),
            Statement::If { accept, reject, .. } => inner(accept).max(inner(reject)) + 1,
            Statement::Switch { cases, .. } => cases.iter().map(|c| inner(&c.body)).sum::<u64>() + 1,
            Statement::Loop { body, continuing, .. } => {
                (inner(body).saturating_add(inner(continuing))).saturating_mul(rounds)
            }
            Statement::Call { function, .. } => known.get(function.index()).copied().unwrap_or(STEPS) + 1,
            _ => 1,
        })
    })
}

/** A text read with only `told` around it: functions and nothing else, among them `wants`. */
fn alone(told: &str, text: &str, wants: &[&str]) -> Result<Module, String> {
    if text.len() > LONGEST {
        return Err(format!("a shader has at most {LONGEST} letters"));
    }
    let rounds = loops_end(text)?;
    let module = parse(&format!("{told}{text}"))?;
    if !module.entry_points.is_empty() || !module.global_variables.is_empty() || !module.overrides.is_empty() {
        return Err("it has no entry points and no variables of its own outside its functions".into());
    }
    let mut known = Vec::new();
    for (_, f) in module.functions.iter() {
        if !counts_alone(f, &f.body) {
            return Err("what a loop counts by may not be changed in it".into());
        }
        known.push(steps(&f.body, &known, rounds)); // a function stands after those it calls
    }
    if known.iter().any(|n| *n > STEPS) {
        return Err(format!(
            "it may take {STEPS} steps for a pixel at most, all loops counted in full"
        ));
    }
    match wants
        .iter()
        .find(|w| !module.functions.iter().any(|(_, f)| f.name.as_deref() == Some(w)))
    {
        Some(missing) => Err(format!("it needs a function {missing}")),
        None => Ok(module),
    }
}

/** The text with its own names changed, so that they never meet another text's. */
fn own_names(text: &str, module: &Module, told: &str, keep: &[&str]) -> String {
    let theirs = tokens(told);
    let functions = module.functions.iter().filter_map(|(_, f)| f.name.as_deref());
    let constants = module.constants.iter().filter_map(|(_, c)| c.name.as_deref());
    let types = module.types.iter().filter_map(|(_, t)| t.name.as_deref());
    let mine: Vec<&str> = functions
        .chain(constants)
        .chain(types)
        .filter(|n| !keep.contains(n) && !theirs.contains(n))
        .collect();
    let word = |c: char| c.is_ascii_alphanumeric() || c == '_';
    let (mut out, mut rest) = (String::with_capacity(text.len() * 2), text);
    while let Some(c) = rest.chars().next() {
        let n = rest.find(|c| !word(c)).unwrap_or(rest.len());
        if n > 0 && mine.contains(&&rest[..n]) && !out.ends_with('.') {
            out.push_str("look_");
        }
        let n = n.max(c.len_utf8());
        out.push_str(&rest[..n]);
        rest = &rest[n..];
    }
    out
}

fn checked(all: String) -> Result<String, String> {
    Validator::new(ValidationFlags::all(), Capabilities::empty())
        .validate(&parse(&all)?)
        .map_err(|e| e.emit_to_string(&all))?;
    Ok(all)
}

/** Where a look says nothing, all of it takes the sun. */
const SUNNY: &str = "fn takes_sun(s: Lit, k: Look) -> bool { return true; }";
/** A look's light, checked, as it stands before every surface. */
pub struct Light {
    /** Before every surface, and before every pass, which may ask for the sky too. */
    lit: String,
    passes: String,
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
/** The whole shader for one surface in this light, or what is wrong with it. */
pub fn whole(surface: &str, names: &[String], light: &Light) -> Result<String, String> {
    let params = numbers("Params", names)?;
    alone(&format!("{SURFACE}{NOISE}{params}"), surface, &["surface"])?;
    checked(format!("{SURFACE}{TABLE}{params}{surface}\n{}{SHADED}", light.lit))
}
/** The same without cutting anything out; none if it cuts nothing out. */
pub fn uncut(whole: &str) -> Option<String> {
    tokens(whole)
        .contains(&"discard")
        .then(|| whole.replace("discard;", "{}"))
}
/** One pass of a look, `scale` of the picture's size. */
pub fn pass(text: &str, light: &Light, scale: f32) -> Result<String, String> {
    let look = &light.passes;
    alone(&format!("{SURFACE}{NOISE}{look}{AT}{CALLS}"), text, &["pass_"])?;
    let size = format!("const SCALE = {scale:?};\n");
    checked(format!("{SURFACE}{NOISE}{look}{AT}{WORLD}{size}{PASS}\n{text}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    const OK: &str = "fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
        return SurfaceOut(vec3f(k.tone) * noise(p.place), 0.5, 0.0, 0.0, p.normal); }";
    const PLAIN: &str = include_str!("plain/light.wgsl");
    fn with(text: &str) -> Result<String, String> {
        whole(text, &["tone".to_string()], &light(PLAIN, &[]).unwrap())
    }
    #[test]
    fn a_pure_function_is_taken() {
        assert!(with(OK).is_ok(), "{:?}", with(OK));
        assert!(own(&light(PLAIN, &[]).unwrap()).is_ok());
        // Names that the look has too are no matter.
        assert!(with(&format!("{OK}\nfn gloss() {{}}")).is_ok());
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
        // Its noise comes from a table, which it cannot name.
        assert!(with(OK).unwrap().contains("textureLoad(noise_table"));
        assert!(with(&OK.replace("noise(p.place)", "textureLoad(noise_table, vec3i(0), 0).x")).is_err());
        assert!(whole(
            OK,
            &["tone: f32 } struct X { a".to_string()],
            &light(PLAIN, &[]).unwrap()
        )
        .is_err());
    }
    #[test]
    fn every_loop_ends() {
        let body = |inner: &str| {
            with(&format!("{OK}\nfn reset(p: ptr<function, i32>) {{ *p = 0; }}\nfn more() -> f32 {{ var n = 0.0; {inner} return n; }}"))
        };
        assert!(body("for (var i = 0; i < 24; i++) { n += f32(i); if (i == 3) { break; } }").is_ok());
        let nested = "for (var i = 0; i < 16; i++) { for (var j = 0; j < 16; j++) { n += 1.0; } }";
        assert!(body(nested).is_ok(), "{:?}", body(nested));
        // Another i, inside or beside it, is no matter.
        assert!(body("for (var i = 0; i < 4; i++) { for (var i = 0; i < 4; i++) { n += f32(i); } }").is_ok());
        for wrong in [
            "loop { n += 1.0; }",
            "while (n < 1.0) { n -= 1.0; }",
            "for (var i = 0; i < 9999; i++) { n += 1.0; }",
            "for (var i = 0; i < 24; ) { n += 1.0; }",
            "for (var i = 0; i < 24; i++) { i = 0; }",
            "for (var i = 0; i < 24; i++) { i -= 1; }",
            "for (var i = 0; i < 24; i++) { i--; }",
            "for (var i = 0; i < 24; i++) { let q = &i; *q = 0; }",
            "for (var i = 0; i < 24; i++) { (i) = 0; }",
            "for (var i = 0; i < 24; i++) { reset(&i); }",
            "for (var i = 0; i < 24; i++) { { if (n > 1.0) { ((i)) = 0; } } }",
            "for (var i = 0; i < 24; i++) /* */ { n += 1.0; }",
            "for (var i = 0; i < 64; i++) { for (var j = 0; j < 64; j++) { for (var l = 0; l < 64; l++) { n += 1.0; } } }",
        ] {
            assert!(body(wrong).is_err(), "{wrong}");
        }
    }
    #[test]
    fn what_is_cut_out_is_cut_once_and_lit_without_a_knife() {
        let text = with(&OK.replace("return", "if (p.uv.x > 0.5) { discard; } return")).unwrap();
        assert!(checked(uncut(&text).unwrap()).is_ok_and(|filled| !tokens(&filled).contains(&"discard")));
        assert!(text.contains("@fragment fn kernel_outline("));
        assert!(uncut(&with(&format!("// discard;\n{OK}")).unwrap()).is_none());
    }
    #[test]
    fn a_light_may_say_where_it_takes_no_sun() {
        let says = format!("{PLAIN}\nfn takes_sun(s: Lit, k: Look) -> bool {{ return s.world.y < 1.0; }}");
        let mine = whole(OK, &["tone".to_string()], &light(&says, &[]).unwrap()).unwrap();
        assert_eq!(mine.matches("-> bool { return s.world.y < 1.0; }").count(), 1);
        assert!(!mine.contains(SUNNY));
        // One that says nothing takes it everywhere.
        let all = with(OK).unwrap();
        assert!(all.contains(SUNNY));
        for wrong in [
            "(s: Lit) -> bool { return true; }",
            "(s: Lit, k: Look) -> f32 { return 1.0; }",
        ] {
            let wrong = format!("fn takes_sun{wrong}");
            let odd = light(&format!("{PLAIN}\n{wrong}"), &[]).unwrap();
            assert!(whole(OK, &["tone".to_string()], &odd).is_err(), "{wrong}");
        }
    }
    /** A pass that asks for all there is: the scene, the light's own sky and an earlier pass. */
    const ASKS: &str = "
fn next(d: vec2f) -> vec2f { return vec2f(d.x * -0.7 - d.y * 0.7, d.x * 0.7 - d.y * 0.7); }
fn pass_(p: At, k: Look) -> vec4f {
	let far = far_at(p.uv);
	if (far > 200.0) { return vec4f(color_at(p.uv), far); }
	let back = sky(reflect(way_at(p.uv), normal_at(p.uv)), rough_at(p.uv), sky_strength(), k);
	var to = vec2f(1.0, 0.0);
	var all = made(0, p.uv).rgb * k.glow;
	for (var i = 0; i < 9; i++) {
		all += made(1, p.uv + to * p.texel).rgb / 9.0;
		to = next(to);
	}
	return vec4f(all + back * metal_at(p.uv) * chance(vec3f(p.pixel, 1.0)), far);
}";
    #[test]
    fn a_look_of_several_passes_is_taken() {
        let light = light(PLAIN, &["glow".to_string()]).unwrap();
        pass(ASKS, &light, 0.5).unwrap_or_else(|e| panic!("{e}"));
        assert!(pass(&ASKS.replace("k.glow", "k.haze"), &light, 0.5).is_err());
        whole(OK, &["tone".to_string()], &light).unwrap_or_else(|e| panic!("{e}"));
    }
    #[test]
    fn a_pass_reads_only_by_the_calls() {
        let ok = "fn pass_(p: At, k: Look) -> vec4f { return vec4f(color_at(p.uv) * k.warm, far_at(p.uv)); }";
        let names = light(PLAIN, &["warm".to_string()]).unwrap();
        assert!(pass(ok, &names, 0.5).is_ok(), "{:?}", pass(ok, &names, 0.5));
        assert!(pass(include_str!("plain/finish.wgsl"), &light(PLAIN, &[]).unwrap(), 1.0).is_ok());
        let sly = ok.replace("color_at(p.uv)", "textureLoad(seen, vec2i(0), 0).rgb");
        assert!(pass(&sly, &names, 0.5).is_err());
        assert!(pass(&ok.replace("k.warm", "world.eye.x"), &names, 0.5).is_err());
    }
}
