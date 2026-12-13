// I-326 (I-312 slice 1): the frontend's foundation. One data layer (src/lib/data.svelte.ts: op,
// allPages, query, action, errorText), one formatter (src/lib/format.ts), the tokens and global
// primitives in +layout.svelte, and this slice's own files at 0 on G-353's measure
// (gates/arch/frontend-copies.ts).
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const read = (f: string) => readFileSync(f, 'utf8');

test('one data layer: op, allPages, query, action and errorText live in data.svelte.ts', () => {
	const data = read('src/lib/data.svelte.ts');
	for (const name of ['op', 'allPages', 'query', 'action', 'errorText'])
		expect(data).toMatch(new RegExp(`export (?:const|async function|function) ${name}\\b`));
	// polling only while the tab is visible, seeded from IndexedDB
	expect(data).toContain('return poll(reload, every)');
	expect(read('src/lib/poll.ts')).toContain('visibilitychange');
	expect(data).toContain('seedStore');
	expect(existsSync('src/lib/error-text.ts')).toBe(false);
	expect(read('src/lib/intents.svelte.ts')).not.toMatch(
		/export (?:const|async function) (op|allPages)\b/
	);
	const async = read('src/lib/Async.svelte');
	expect(async).toContain('role="status"');
	expect(async).toContain('role="alert"');
});

test('one formatter: format.ts formats dates, durations, hashes, plurals and sizes', async () => {
	const f = await import('../src/lib/format');
	const now = Date.parse('2026-12-10T12:00:00Z');
	expect(f.ago('2026-12-10T11:59:30Z', now)).toBe('30s');
	expect(f.ago('2026-12-10T09:00:00Z', now)).toBe('3h');
	expect(f.ago('2026-12-08T12:00:00Z', now)).toBe('2d');
	expect(f.stamp('2026-12-10T09:05:33.120Z')).toBe('2026-12-10 09:05');
	expect(f.day('2026-12-10T09:05:33Z')).toBe('2026-12-10');
	expect(f.duration(90)).toBe('2 min');
	expect(f.duration(7200)).toBe('2 h');
	expect(f.duration(3 * 86400)).toBe('3 d');
	expect(f.short('0123456789abcdef', 7)).toBe('0123456');
	expect(f.plural(1, 'memory', 'memories')).toBe('1 memory');
	expect(f.plural(2, 'experience')).toBe('2 experiences');
	expect(f.bytes(2048)).toBe('2.0 KB');
	expect(f.bytes(null)).toBe('');
});

test('tokens and global primitives live in +layout.svelte', () => {
	const layout = read('src/routes/+layout.svelte');
	for (const token of [
		'--text-xs',
		'--text-sm',
		'--text-md',
		'--text-lg',
		'--text-xl',
		'--space-1',
		'--space-6',
		'--tracking-label',
		'--radius-pill'
	])
		expect(layout).toContain(`${token}:`);
	for (const primitive of [
		'.error',
		'.empty',
		'.card',
		'.card.inset',
		'.btn',
		'.plain',
		'.list',
		'.label',
		'.pill'
	])
		expect(layout).toContain(primitive);
});

test("this slice's files are at 0 on G-353's measure", () => {
	const r = spawnSync(process.execPath, ['gates/arch/frontend-copies.ts'], { encoding: 'utf8' });
	expect(r.status).toBe(0);
	const listed = r.stderr.split('\n').map((l) => l.split(':')[0]);
	const slice = [
		'src/lib/brain.ts',
		'src/lib/intents.svelte.ts',
		'src/lib/MailLane.svelte',
		'src/lib/release-card.ts',
		'src/lib/billing-view.ts',
		'src/lib/blobs.ts',
		'src/lib/data.svelte.ts',
		'src/lib/Async.svelte'
	];
	const offenders = listed.filter((f) => slice.includes(f) || f.startsWith('src/lib/shell/'));
	expect(offenders).toEqual([]);
});
