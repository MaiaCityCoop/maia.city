// A new delivery tool is signed alone: the card says so and lists no check (I-467).
import { expect, test } from 'bun:test';
import { checkCode, effect, refusal, type Policy } from '../src/lib/policy-card';

test('the tool changes no check and releases nothing', () => {
	expect(effect({ checks: 335 } as Policy)).toBe(
		'The new tool runs the same 335 checks. This releases nothing.'
	);
	expect(checkCode('474e48a8'.padEnd(64, 'b'))).toBe('code 474e 48a8');
});

test('a refusal says nothing was signed; a missing answer never claims that', () => {
	for (const code of [
		'delivery_busy',
		'stale_review',
		'bad_signature: x',
		'policy_changed',
		'checks_travel',
		'odd'
	])
		expect(refusal(code, 400)).toBeString();
	expect(refusal('stale_review', 400)).toContain('Nothing was signed');
	expect(refusal('internal', 500)).toBeNull();
	expect(refusal('', 0)).toBeNull();
});
