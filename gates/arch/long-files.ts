// I-93: files stay small enough to read. Counts source files (.ts, .tsx, .svelte) over 400 lines
// in api, src, scripts, delivery, e2e and mods. 10 on 2026-12-08. Prints the count; the rule is <= 10 and
// the ratchet tightens it as files are split. I-282: a folder that is not there (mods, since the
// maia mod was deleted) counts nothing (files() lists only what git tracks).
import { files, report, text } from './lib';

const MAX_LINES = 400;

report(
	files('api', 'src', 'scripts', 'delivery', 'e2e', 'mods')
		.filter((f) => /\.(ts|tsx|svelte)$/.test(f))
		.map((f) => ({ f, lines: text(f).split('\n').length - 1 }))
		.filter((x) => x.lines > MAX_LINES)
		.map((x) => `${x.f}: ${x.lines} lines`)
);
