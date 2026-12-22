// The avenMAIA chat shows no blank space while an answer streams. Seen 2026-12-07: the
// model's text starts with empty lines and empty rounds were joined with blank lines into a
// pre-wrap bubble, so the bubble was tall and empty.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { streamText, tidy } from '../src/lib/maia-stream';

test('each round is trimmed of leading and trailing blank lines; empty rounds are dropped', () => {
	expect(
		streamText([
			{ text: '\n\n  \nLooking at the board.\n\n' },
			{ text: '\n\n' },
			{ text: '' },
			{ text: '\n  Done: I-41 is archived.\n \n' }
		])
	).toBe('Looking at the board.\n\n  Done: I-41 is archived.');
	expect(streamText([{ text: '\n\n' }, { text: ' \n' }])).toBe('');
});

test('a message keeps its inner lines and indentation', () => {
	expect(tidy('\n\nOne\n\n  - two\n\n')).toBe('One\n\n  - two');
});

test('the chat uses it: no bubble until there is text, and no template whitespace inside', () => {
	const src = readFileSync(new URL('../src/lib/MaiaChat.svelte', import.meta.url), 'utf8');
	expect(src).toMatch(/from '\.\/maia-stream(\.ts)?'/);
	expect(src).not.toMatch(/\.join\('\\n\\n'\)/);
	// pre-wrap renders the newline and tabs between the tag and the text as blank space
	expect(src).not.toMatch(/<p class="msg[^>]*>\s*\n\s*\{/);
	expect(src).toMatch(/\{tidy\(m\.content\)\}/);
});
