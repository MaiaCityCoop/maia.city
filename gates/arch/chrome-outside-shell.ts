// Page chrome lives in the one app shell (src/lib/shell). Samuel, 2026-12-09: the top bar is
// the logo and the route's title, nothing else, standardized across every route; one left and one
// right aside for sub-nav, tabs and metadata, the same in style and logic; one bottom bar for back,
// the aside buttons and the nav pill. Counts, in src, outside src/lib/shell:
//   - an <aside> (hand the view's side content to the shell: useShell({ left, right }));
//   - an <h1> (the top bar's title is the page's only one; signed-out pages keep their own:
//     the landing, the league, the legal pages, login and consent);
//   - a page header: an eyebrow followed by an <h1>/<h2> title ('MAIA CITY · LAW / Skills');
//   - a NavPill or BottomBar drawn anywhere but the page and the shell, and a BackButton;
//   - the environment's name shown anywhere but the account menu (no badge in the top bar).
// Must be 0. Every violation is printed with its file, line and the fix.
import { files, report, text } from './lib';

const SHELL = 'src/lib/shell/';
const PAGE = 'src/routes/+page.svelte';
/** Signed-out pages draw their own page (left out on purpose). */
const OWN_PAGE = [
	'src/lib/Landing.svelte',
	'src/lib/Legal.svelte',
	'src/lib/league/',
	'src/routes/login/',
	'src/routes/consent/'
];
const ACCOUNT_MENU = 'src/lib/NavPill.svelte';

const found: string[] = [];
const flag = (f: string, line: number, what: string) => found.push(`${f}:${line} ${what}.`);
for (const f of files('src')) {
	if (!f.endsWith('.svelte') || f.startsWith(SHELL)) continue;
	const lines = text(f).split('\n');
	const ownPage = OWN_PAGE.some((p) => f.startsWith(p));
	lines.forEach((text, i) => {
		const at = i + 1;
		if (/<aside\b/.test(text))
			flag(f, at, 'an <aside>: hand it to the shell with useShell({ left, right })');
		if (/<h1\b/.test(text) && !ownPage)
			flag(f, at, "an <h1>: the top bar's title is the page's title (apps.ts or useShell title)");
		if (/class="[^"]*\beyebrow\b[^"]*"/.test(text) && !/<h[3-6]\b/.test(text)) {
			const next = lines.slice(i + 1).find((l) => l.trim());
			if (next && /^\s*<h[12]\b/.test(next))
				flag(f, at, 'a page header (eyebrow and title): the top bar says where you are');
		}
		if (/<(NavPill|BottomBar)\b/.test(text) && f !== PAGE)
			flag(f, at, 'the nav pill or bottom bar drawn outside the page: the shell draws it');
		if (/\bBackButton\b/.test(text))
			flag(f, at, 'a back button of its own: hand it to the shell with useShell({ back })');
		if (/\{ENV_NAME\}|data-env=/.test(text) && f !== ACCOUNT_MENU)
			flag(f, at, "the environment's name: it is shown in the account menu only");
	});
}
report(found);
