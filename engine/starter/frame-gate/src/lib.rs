//! Whether a run held 60 pictures a second at full size. It only says what it finds; what follows
//! from that is for whoever asked.
mod abi;

use abi::Input;

fn gate(i: &Input) -> Vec<String> {
    let [own, run] = [|i: &Input, n: &str| i.param(n), |i: &Input, n: &str| i.param(&format!("run_{n}"))];
    let mut found = Vec::new();
    let mut wrong = |is: bool, what: String| {
        if is {
            found.push(what);
        }
    };
    wrong(run(i, "killed") > 0.5, "The browser closed the page.".into());
    wrong(run(i, "error") > 0.5, "It ended with an error.".into());
    let (seconds, least) = (run(i, "seconds"), own(i, "seconds"));
    wrong(seconds < least, format!("Watched for {seconds:.0} s only; {least:.0} s say something."));
    let (lines, all) = (run(i, "height").min(run(i, "width")), own(i, "lines"));
    wrong(lines < all, format!("The picture has {lines:.0} lines, not {all:.0}."));
    let (late, may) = (run(i, "late") * 100.0, own(i, "late") * 100.0);
    wrong(late > may, format!("{late:.1}% of the pictures came late; {may:.1}% may."));
    let (heat, most) = (run(i, "heat"), own(i, "heat"));
    wrong(heat > most, format!("It got {heat:.2} times slower while it ran; {most:.2} is the most."));
    let (programs, limit) = (run(i, "programs"), own(i, "programs"));
    wrong(programs > limit, format!("Its programs take {programs:.1} ms for a picture; {limit:.1} is the most."));
    found
}
program!(gate);
