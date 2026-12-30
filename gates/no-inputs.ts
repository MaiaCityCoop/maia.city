// (global) Read-only views have no input fields. Metric: counts <input>, <textarea>,
// <select> and contenteditable in the app's views; sign-in, consent, the admin Members page,
// the avenMAIA chat (the one place to talk to the orchestrator), the level 2 email
// and code step (src/lib/EmailLevel.svelte, Samuel 2026-12-08, auth like sign-in) and the
// profile page's one rename field (src/lib/RenameField.svelte, Samuel 2026-12-09, rename
// yourself and your passkeys) and the inbox's one search field (src/lib/MailSearch.svelte:
// Samuel 2026-12-10, no inputs other than search) are the only places allowed to take input.
// The slider that plays worlds and films to a second (src/lib/engine/Transport.svelte, Samuel
// 2026-12-28: playback) and the one field the league's way in asks its questions with
// (src/lib/league/Ask.svelte, Samuel 2026-12-30: name, email, code and nomination, "1 large input
// field at time") are the others; sign-in itself has none any more. The rule is == 0.
import { files, text } from './arch/lib';
const ALLOWED = new Set([
	'src/lib/engine/Transport.svelte',
	'src/lib/EmailLevel.svelte',
	'src/lib/MaiaChat.svelte',
	'src/lib/MailSearch.svelte',
	'src/lib/Members.svelte',
	'src/lib/RenameField.svelte',
	'src/lib/league/Ask.svelte',
	'src/routes/login/+page.svelte',
	'src/routes/consent/+page.svelte'
]);
const INPUT = /<input\b|<textarea\b|<select\b|contenteditable/g;

let count = 0;
for (const f of files('src').filter((f) => f.endsWith('.svelte'))) {
	if (ALLOWED.has(f)) continue;
	const hits = text(f).match(INPUT);
	if (hits) {
		count += hits.length;
		console.error(`${f}: ${hits.length}`);
	}
}
console.log(count);
