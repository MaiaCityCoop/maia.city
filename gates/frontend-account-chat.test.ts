// I-329 (I-312 slice 4): the account, chat, landing and route views use the shared data layer
// (src/lib/data.svelte.ts), the one formatter (src/lib/format.ts) and the tokens and primitives of
// +layout.svelte; G-353 (gates/arch/frontend-copies.ts) measures every one of them at 0 (I-481). The
// two OAuth cards (login, consent) share <AuthCard>, rendered here on the server (G-131).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createRawSnippet } from 'svelte';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';

// Components load compiled for the server, as SvelteKit renders them.
Bun.plugin({
	name: 'svelte-server',
	setup(b) {
		b.onLoad({ filter: /\.svelte$/ }, async (a) => ({
			contents: compile(await Bun.file(a.path).text(), { generate: 'server', filename: a.path }).js
				.code,
			loader: 'js'
		}));
	}
});

test('<AuthCard> draws its page and the action error once, as an alert', async () => {
	const { default: AuthCard } = await import('../src/lib/AuthCard.svelte');
	const children = createRawSnippet(() => ({ render: () => '<h1>Sign in</h1>' }));
	const failed = render(AuthCard, { props: { error: 'Code expired', children } }).body;
	expect(failed).toContain('<h1>Sign in</h1>');
	expect(failed.match(/role="alert"/g)).toHaveLength(1);
	expect(failed).toMatch(/role="alert"[^>]*>Code expired</);
	const fine = render(AuthCard, { props: { error: null, children } }).body;
	expect(fine).toContain('<h1>Sign in</h1>');
	expect(fine).not.toContain('role="alert"');
});

test('the OAuth sign-in cards share <AuthCard>', () => {
	for (const route of ['src/routes/login/+page.svelte', 'src/routes/consent/+page.svelte']) {
		const page = readFileSync(route, 'utf8');
		expect(page).toContain('<AuthCard');
		expect(page).not.toMatch(/<style/);
	}
});
