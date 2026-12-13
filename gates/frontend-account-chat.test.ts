// I-329 (I-312 slice 4): the account, chat, landing and route views use the shared data layer
// (src/lib/data.svelte.ts), the one formatter (src/lib/format.ts) and the tokens and primitives of
// +layout.svelte: each of them is at 0 on G-353's measure (gates/arch/frontend-copies.ts). The two
// OAuth cards (login, consent) share <AuthCard>.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SLICE = [
	'src/lib/Auth.svelte',
	'src/lib/AuthCard.svelte',
	'src/lib/EmailLevel.svelte',
	'src/lib/Identities.svelte',
	'src/lib/Members.svelte',
	'src/lib/Membership.svelte',
	'src/lib/Profile.svelte',
	'src/lib/RenameField.svelte',
	'src/lib/Landing.svelte',
	'src/lib/LandingLinks.svelte',
	'src/lib/Legal.svelte',
	'src/lib/NavPill.svelte',
	'src/lib/ProgressBar.svelte',
	'src/lib/MaiaChat.svelte',
	'src/lib/ChatImages.svelte',
	'src/lib/ChatSteps.svelte',
	'src/lib/ChatThinking.svelte',
	'src/lib/VoiceInput.svelte',
	'src/routes/+page.svelte',
	'src/routes/consent/+page.svelte',
	'src/routes/login/+page.svelte'
];

test("this slice's files are at 0 on G-353's measure", () => {
	const r = spawnSync(process.execPath, ['gates/arch/frontend-copies.ts'], { encoding: 'utf8' });
	expect(r.status).toBe(0);
	const listed = r.stderr.split('\n').map((l) => l.split(':')[0]);
	expect(listed.filter((f) => SLICE.includes(f))).toEqual([]);
});

test('the OAuth sign-in cards share <AuthCard>', () => {
	const card = readFileSync('src/lib/AuthCard.svelte', 'utf8');
	expect(card).toContain('role="alert"');
	for (const route of ['src/routes/login/+page.svelte', 'src/routes/consent/+page.svelte']) {
		const page = readFileSync(route, 'utf8');
		expect(page).toContain('<AuthCard');
		expect(page).not.toMatch(/<style/);
	}
});
