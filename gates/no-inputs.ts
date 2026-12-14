// G-5 (global) Read-only views have no input fields. Metric: counts <input>, <textarea>,
// <select> and contenteditable in the app's views; sign-in, consent, the admin Members page,
// the avenMAIA chat (I-30, the one place to talk to the orchestrator), the level 2 email
// and code step (src/lib/EmailLevel.svelte, I-146: Samuel 2026-12-08, auth like sign-in) and the
// profile page's one rename field (src/lib/RenameField.svelte, I-236: Samuel 2026-12-09, rename
// yourself and your passkeys) and the inbox's one search field (src/lib/MailSearch.svelte, I-370:
// Samuel 2026-12-10, no inputs other than search) are the only places allowed to take input.
// src/lib/AnswerField.svelte is the one field for an answer in one's own words to a question an agent
// asked on the board (I-459: Samuel 2026-12-14, answer agents' questions on the board).
// The rule is == 0.
import { files, text } from './arch/lib';
const ALLOWED = new Set([
	'src/lib/AnswerField.svelte',
	'src/lib/Auth.svelte',
	'src/lib/EmailLevel.svelte',
	'src/lib/MaiaChat.svelte',
	'src/lib/MailSearch.svelte',
	'src/lib/Members.svelte',
	'src/lib/RenameField.svelte',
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
