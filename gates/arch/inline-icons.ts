// An icon is drawn once, in src/lib/Icon.svelte. Counts every inline <svg>
// in a .svelte file other than Icon.svelte and Logo.svelte whose viewBox is a fixed string: a fixed
// box is a drawn icon. Charts and scenes size their box from data ({...}) and are not counted.
// Add the icon to Icon.svelte and use <Icon name="..." />. Must be 0.
import { frontend, report } from './frontend-files';

const OWN = new Set(['src/lib/Icon.svelte', 'src/lib/Logo.svelte']);
const findings: string[] = [];
for (const { path, text, lineOf } of frontend(/\.svelte$/)) {
	if (OWN.has(path)) continue;
	for (const m of text.matchAll(/<svg\b[^>]*>/g))
		if (/\bviewBox\s*=\s*["'][^"'{]*["']/.test(m[0]))
			findings.push(
				`${path}:${lineOf(m.index)} an inline icon: add it to Icon.svelte and use <Icon name=... />`
			);
}
report(findings, 'rule 38');
