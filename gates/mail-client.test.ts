// G (I-370) The inbox reads like a mail app. Samuel, 2026-12-10 (two screenshots at 1440 px): the
// inbox was a narrow card in an empty page whose mails unfolded inline and made the card jump.
// Decided on I-370:
//   - mail.list searches on the server (q: address or subject), filters by flow, answers a short
//     one-line preview of each mail's text, the total that matches, and counts per direction and
//     flow for the aside; the list needs no mail.get per row;
//   - times read like a mail app's ('12:15' today, 'Yesterday', '8 Dec'), rows sit in day groups
//     (Today, Yesterday, then dates), and a status shows only when it is not the normal one;
//   - the list and a reading pane sit side by side: the list has a fixed width and never unfolds a
//     mail inline; ?v=inbox&m=<id> opens a mail; a phone shows one pane with a way back;
//   - the search field is the inbox's one input, in its own component (G-5 allows it by name).
// I-148 stays: admins only, read-only otherwise, a mail's HTML is never rendered.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useApp } from '../test/helpers/app';

const { run, sql } = useApp('mail-client');
const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');
const sam = { ...ada, id: 'u-sam', name: 'Sam', agent: false, client: undefined, email: null };

async function mail(
	direction: 'in' | 'out',
	from: string,
	to: string,
	subject: string,
	text: string,
	flow: string | null,
	at: string
) {
	await sql(
		`INSERT INTO mail_message (direction, stream, from_address, to_address, subject, text_body, flow,
		   status, created_at) VALUES ($1, 'outbound', $2, $3, $4, $5, $6, $7, $8)`,
		[direction, from, to, subject, text, flow, direction === 'in' ? 'received' : null, at]
	);
}

test('mail.list searches on the server, filters by flow and answers previews, total and counts', async () => {
	const long = `Hello Tom,\n\n  your   level 2 link is ready. ${'x'.repeat(300)}`;
	await mail(
		'out',
		'hi@maia.city',
		'tom@example.org',
		'Your level 2',
		long,
		'level-2',
		'2026-12-10T09:00:00Z'
	);
	await mail(
		'out',
		'hi@maia.city',
		'ada@example.org',
		'You are invited',
		'Come in',
		'invite',
		'2026-12-09T09:00:00Z'
	);
	await mail(
		'out',
		'hi@maia.city',
		'eve@example.org',
		'Your code',
		'Code 1',
		'email-code',
		'2026-12-08T09:00:00Z'
	);
	await mail(
		'in',
		'eve@example.org',
		'hello@maia.city',
		'Hello 100%_off',
		'Hi there',
		null,
		'2026-12-07T09:00:00Z'
	);

	const all = await run('mail.list', {}, sam);
	expect(all.total).toBe(4);
	expect(all.counts).toEqual({
		all: 4,
		out: 3,
		in: 1,
		flows: { 'email-code': 1, invite: 1, 'level-2': 1 }
	});
	const tom = all.mails.find((m: { to: string }) => m.to === 'tom@example.org');
	expect(tom.preview.startsWith('Hello Tom, your level 2 link is ready.')).toBe(true);
	expect(tom.preview.length).toBeLessThanOrEqual(120);
	expect(tom).not.toHaveProperty('text');

	const by = async (input: object) =>
		(await run('mail.list', input, sam)).mails.map((m: { subject: string }) => m.subject);
	expect(await by({ q: 'EVE@example' })).toEqual(['Your code', 'Hello 100%_off']);
	expect(await by({ q: 'invited' })).toEqual(['You are invited']);
	expect(await by({ q: '100%_' })).toEqual(['Hello 100%_off']);
	expect(await by({ q: '%' })).toEqual(['Hello 100%_off']);
	expect(await by({ flow: 'invite' })).toEqual(['You are invited']);
	expect(await by({ direction: 'in', q: 'eve' })).toEqual(['Hello 100%_off']);
	const found = await run('mail.list', { q: 'eve@' }, sam);
	expect(found.total).toBe(2);
	// The aside's counts are the whole mailbox's, whatever the search.
	expect(found.counts.all).toBe(4);
});

test('times, day groups and statuses read like a mail app', async () => {
	const { mailTime, mailDay } = await import('../src/lib/format');
	const { byDay, loudStatus, initial } = await import('../src/lib/mail');
	const now = Date.parse('2026-12-10T15:00:00Z');
	expect(mailTime('2026-12-10T12:15:00Z', now)).toBe('12:15');
	expect(mailTime('2026-12-09T23:59:00Z', now)).toBe('Yesterday');
	expect(mailTime('2026-12-08T17:37:00Z', now)).toBe('8 Dec');
	expect(mailTime('2025-12-08T17:37:00Z', now)).toBe('8 Dec 2025');
	expect(mailDay('2026-12-10T00:01:00Z', now)).toBe('Today');
	expect(mailDay('2026-12-09T00:01:00Z', now)).toBe('Yesterday');
	expect(mailDay('2026-12-08T17:37:00Z', now)).toBe('Tuesday, 8 December');

	const mails = [
		{ id: 'a', created_at: '2026-12-10T12:00:00Z' },
		{ id: 'b', created_at: '2026-12-10T08:00:00Z' },
		{ id: 'c', created_at: '2026-12-09T08:00:00Z' },
		{ id: 'd', created_at: '2026-12-08T08:00:00Z' }
	];
	expect(byDay(mails, now).map((g) => [g.label, g.mails.map((m) => m.id)])).toEqual([
		['Today', ['a', 'b']],
		['Yesterday', ['c']],
		['Tuesday, 8 December', ['d']]
	]);
	for (const quiet of ['sent', 'delivered', 'opened', 'clicked', 'received', null])
		expect(loudStatus(quiet)).toBeNull();
	for (const loud of ['bounced', 'failed', 'spam', 'local', 'queued'])
		expect(loudStatus(loud)).toBe(loud);
	expect(initial('eve@example.org')).toBe('E');
	expect(initial('')).toBe('?');
});

test('the list sits beside a reading pane, never unfolds a mail, and ?m= opens one', () => {
	const inbox = read('src/lib/Inbox.svelte');
	const page = read('src/routes/+page.svelte');
	// One list, one pane: a mail opens in the pane, never inline under its row.
	expect(inbox).toMatch(/<Card as="div" class="mails">/);
	expect(inbox).toMatch(/<MailPane\b/);
	expect(inbox).not.toMatch(/aria-expanded/);
	// The list's width is fixed, not sized by its content.
	expect(inbox).toMatch(/grid-template-columns:\s*var\(--mail-list\)\s+minmax\(0,\s*1fr\)/);
	expect(inbox).toMatch(/--mail-list:\s*\d+(\.\d+)?rem/);
	expect(inbox).not.toMatch(/max-width:\s*48rem/);
	// Up and down move through the list.
	expect(inbox).toMatch(/ArrowDown/);
	expect(inbox).toMatch(/ArrowUp/);
	// The deep link: the page hands ?m= to the inbox and the inbox writes it back.
	expect(page).toMatch(/<Inbox\s[^>]*mail=\{route\.m\}/);
	expect(page).toMatch(/onMail=\{\(m\) => go\(\{ v: 'inbox', m \}\)\}/);
	// A phone shows one pane and the shell's way back to the list.
	expect(read('src/lib/back.ts')).toMatch(/inbox: 'Back to Inbox'/);
	expect(inbox).toMatch(/back:[^}]*to: 'inbox'/);

	// The pane shows text only, never HTML; the search is the one input, in its own component.
	const pane = read('src/lib/MailPane.svelte');
	expect(pane).not.toMatch(/\{@html|<iframe/);
	expect(inbox + pane).not.toMatch(/<(input|textarea|select|form)\b|contenteditable/);
	const search = read('src/lib/MailSearch.svelte');
	expect(search.match(/<input\b/g)).toHaveLength(1);
	expect(search).toMatch(/type="search"/);
	expect(search).not.toMatch(/<(textarea|select|form)\b|contenteditable/);
	expect(inbox).toMatch(/<MailSearch\b/);
});
