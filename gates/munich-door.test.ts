// The 3D city is open to everyone with an account, and loads for nobody else.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

test('both views of the city ask for an account before they load', () => {
	for (const route of ['munich', 'munich-story']) {
		const page = readFileSync(`src/routes/${route}/+page.svelte`, 'utf8');
		expect(page).toMatch(/<SignedIn>\s*<Munich view="\w+" \/>\s*<\/SignedIn>/);
	}
});
