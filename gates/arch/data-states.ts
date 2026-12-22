// A component that fetches shows that it is waiting and that it failed.
// Counts, per .svelte in src that calls op(), fetch() or opens a live query: a missing error state
// (an element with role="alert") and a missing loading state (aria-busy, or role="status").
// A component whose failure leaves nothing to show says so in a `// no error state: <why>` (or
// `no loading state:`) comment. Ratchet: only falls.
import { frontend, report } from './frontend-files';

const FETCHES = /\bop(?:<[^>]*>)?\(|\bfetch\(|\blive(?:<[^>]*>)?\(|\.start\(\)/;
const STATES = [
	{ what: 'error', has: /role="alert"|no error state:/ },
	{ what: 'loading', has: /aria-busy|role="status"|no loading state:/ }
];

const findings: string[] = [];
for (const { path, text, lineOf } of frontend(/\.svelte$/)) {
	const m = FETCHES.exec(text);
	if (!m) continue;
	for (const { what, has } of STATES)
		if (!has.test(text))
			findings.push(
				`${path}:${lineOf(m.index)} fetches but has no ${what} state: render ${what === 'error' ? 'role="alert"' : 'aria-busy or role="status"'} or say why in a "no ${what} state:" comment`
			);
}
report(findings, 'rule 39');
