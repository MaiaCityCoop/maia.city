// I-184 (rule 36 of I-175): stacking comes from one scale. Counts every z-index in src that is not
// var(--z-...), the layers declared in src/lib/brand/brand.css. Must be 0.
import { frontend, report } from './frontend-files';

const findings: string[] = [];
for (const { path, text } of frontend()) {
	text.split('\n').forEach((line, i) => {
		if (/^\s*--z-[\w-]+\s*:/.test(line)) return;
		if (/z-index\s*:(?!\s*var\(--z-)/.test(line) || /zIndex\s*=\s*['"\d-]/.test(line))
			findings.push(
				`${path}:${i + 1} a z-index outside the scale: use var(--z-...) from brand.css`
			);
	});
}
report(findings, 'rule 36');
