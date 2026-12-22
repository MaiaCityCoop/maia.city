// The one formatter (src/lib/format.ts).
import { expect, test } from 'bun:test';
import * as f from '../src/lib/format';

const now = Date.parse('2026-12-10T12:00:00Z');

test('ago is compact and never negative', () => {
	expect(f.ago('2026-12-10T12:00:05Z', now)).toBe('0s');
	expect(f.ago('2026-12-10T11:58:00Z', now)).toBe('2m');
	expect(f.ago('2026-12-10T09:00:00Z', now)).toBe('3h');
	expect(f.ago('2026-12-01T12:00:00Z', now)).toBe('9d');
});

test('stamps, days and clocks read the ISO string as written (UTC)', () => {
	expect(f.stamp('2026-12-10T09:05:33.120Z')).toBe('2026-12-10 09:05');
	expect(f.day('2026-12-10T09:05:33Z')).toBe('2026-12-10');
	expect(f.clock('2026-12-10T09:05:33Z')).toBe('09:05');
	// ICU joins date and time with ', ' or ' at ' depending on its version
	expect(f.longStamp('2026-10-30T09:20:00Z')).toMatch(/^Friday, October 30(,| at) 9:20 AM UTC$/);
});

test('durations round to their largest unit', () => {
	expect(f.duration(0)).toBe('0 min');
	expect(f.duration(1800)).toBe('30 min');
	expect(f.duration(3600)).toBe('1 h');
	expect(f.duration(19 * 3600)).toBe('19 h');
	expect(f.duration(86400)).toBe('1 d');
});

test('hashes, plurals and sizes', () => {
	expect(f.short('abcdef0123456789')).toBe('abcdef0');
	expect(f.plural(0, 'revert')).toBe('0 reverts');
	expect(f.plural(1, 'fix round')).toBe('1 fix round');
	expect(f.plural(3, 'memory', 'memories')).toBe('3 memories');
	expect(f.bytes(undefined)).toBe('');
	expect(f.bytes(512)).toBe('512 B');
	expect(f.bytes(20480)).toBe('20 KB');
	expect(f.bytes(3.4 * 1024 * 1024)).toBe('3.4 MB');
});
