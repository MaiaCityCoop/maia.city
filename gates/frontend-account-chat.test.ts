// I-329 (I-312 slice 4): the account, chat, landing and route views use the shared data layer
// (src/lib/data.svelte.ts), the one formatter (src/lib/format.ts) and the tokens and primitives of
// +layout.svelte; G-353 (gates/arch/frontend-copies.ts) measures every one of them at 0 (I-481). The two
// OAuth cards (login, consent) share <AuthCard>.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

test('the OAuth sign-in cards share <AuthCard>', () => {
	const card = readFileSync('src/lib/AuthCard.svelte', 'utf8');
	expect(card).toContain('role="alert"');
	for (const route of ['src/routes/login/+page.svelte', 'src/routes/consent/+page.svelte']) {
		const page = readFileSync(route, 'utf8');
		expect(page).toContain('<AuthCard');
		expect(page).not.toMatch(/<style/);
	}
});
