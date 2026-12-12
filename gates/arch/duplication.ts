// G-38 (I-27, I-375) Single source of truth: one fact, one home. Counts duplicated code: windows
// of 8 consecutive non-trivial lines (whitespace collapsed) that occur in more than one place in
// api/, src/ and scripts/. Each extra occurrence counts once; overlapping windows merge. A rule,
// not a ratchet: must be 0. Each copy is named on stderr beside the place it copies.
import { Glob } from 'bun';
const W = 8;
const seen = new Map<string, string>();
const dupLines = new Set<string>();
const copies: string[] = [];
for (const f of new Glob('{api,src,scripts}/**/*.{ts,svelte}').scanSync('.')) {
	const lines = (await Bun.file(f).text())
		.split('\n')
		.map((l, i) => ({ i, t: l.replace(/\s+/g, ' ').trim() }))
		.filter((l) => l.t.length > 3 && !/^(\/\/|\*|\/\*|import |export \{|[})\]];?,?)$/.test(l.t));
	for (let k = 0; k + W <= lines.length; k++) {
		const key = lines
			.slice(k, k + W)
			.map((l) => l.t)
			.join('\n');
		const at = `${f}:${lines[k].i + 1}`;
		const first = seen.get(key);
		if (!first) seen.set(key, at);
		else {
			copies.push(`${at} copies ${first}`);
			for (const l of lines.slice(k, k + W)) dupLines.add(`${f}:${l.i}`);
		}
	}
}
for (const c of copies) console.error(c);
console.log(dupLines.size);
