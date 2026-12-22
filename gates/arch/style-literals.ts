// I-184 (rule 34 of I-175): colors and type come from the tokens. Counts, in src, every hex, rgb()
// or hsl() color and every font-family stack written outside a custom property's declaration
// (`--name: ...`, the tokens in src/lib/brand/brand.css). Use var(--token), or
// color-mix(in srgb, var(--token) N%, transparent) for a shade. Ratchet: only falls.
import { frontend, report } from './frontend-files';

const COLOR = /(?<![&\w])#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g;
const FONT = /font-family\s*:(?!\s*(?:var\(|inherit\b|unset\b|initial\b))/g;
const TOKEN = /^\s*--[\w-]+\s*:/;

const findings: string[] = [];
for (const { path, text } of frontend()) {
	text.split('\n').forEach((line, i) => {
		const t = line.trim();
		if (TOKEN.test(line) || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
		for (const _ of line.matchAll(COLOR))
			findings.push(`${path}:${i + 1} a color written by hand: use a token from brand.css`);
		for (const _ of line.matchAll(FONT))
			findings.push(
				`${path}:${i + 1} a font stack written by hand: use var(--sans), var(--serif) or another type token`
			);
	});
}
report(findings, 'rule 34');
