// G (I-30) avenMAIA chat: admins only, through maia.chat alone. v2 (I-195): the nav pill is
// everyone's now (G-102), so this gate keeps only what is avenMAIA's. Samuel, 2026-12-09: the star
// is in everyone's pill, "just disabled for non admin": only admins are handed onMaia, without it
// the star is disabled; the chat renders only for admins and reaches her only through the
// maia.chat op (no fetch, no model or key in the browser).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const page = readFileSync('src/routes/+page.svelte', 'utf8');
const chat = readFileSync('src/lib/MaiaChat.svelte', 'utf8');
const pill = readFileSync('src/lib/NavPill.svelte', 'utf8');

test('the star is in every pill, disabled unless the page hands it an onMaia; only admins get one', () => {
	expect(pill).toMatch(/onMaia\?: \(\) => void/);
	const star = pill.slice(
		pill.indexOf('bind:this={star}'),
		pill.indexOf('</button>', pill.indexOf('bind:this={star}'))
	);
	expect(star).toMatch(/disabled=\{!onMaia\}/);
	expect(star).toMatch(/onclick=\{onMaia\}/);
	expect(pill).not.toMatch(/\{#if onMaia\}/);
	const at = page.indexOf('<NavPill');
	expect(page.slice(at, page.indexOf('/>', at))).toMatch(
		/onMaia=\{isAdmin \? \(\) => \(chatOpen = !chatOpen\) : undefined\}/
	);
	expect(page).toMatch(/const isAdmin = \$derived\(me\?\.role === 'admin'\);/);
});

test('the chat renders only for admins', () => {
	expect(page.match(/<MaiaChat\b/g)).toHaveLength(1);
	const at = page.indexOf('<MaiaChat');
	expect(page.slice(page.lastIndexOf('{#if', at), at)).toMatch(/\{#if isAdmin && chatOpen\}/);
});

test('the chat reaches avenMAIA only through the maia.chat op', () => {
	expect(chat).toMatch(/opStream<Reply>\('maia\.chat'/);
	expect(chat).toMatch(/op<Reply>\('maia\.chat'/);
	expect(chat).not.toMatch(/\bfetch\(/);
	expect(chat).not.toMatch(/new (WebSocket|EventSource)\(/);
	expect(chat).not.toMatch(/api[_-]?key|model:\s*['"]/i);
});
