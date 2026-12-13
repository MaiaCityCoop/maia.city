import { expect, test } from 'bun:test';
import { judgeValue } from '../api/gates/rule';
import { judgeLocal } from '../scripts/gates-changed';
test('main history never loosens the signed baseline in either direction', () => {
	for (const [rule, baseline, value, main, pass] of [
		['<= 100', 8, 8, 10, true],
		['<= 100', 8, 10, 10, false],
		['<= 100', 8, 11, 10, false],
		['<= 100', 8, 10, null, false],
		['<= 100', 8, 150, 150, false],
		['>= 0.8', 0.9, 0.9, 0.85, true],
		['>= 0.8', 0.9, 0.85, 0.85, false],
		['>= 0.8', 0.9, 0.84, 0.85, false],
		['== 0', null, 1, 1, false]
	] as const) {
		const result = judgeLocal({ rule, baseline, main, tolerance: 0 }, value);
		expect(result).toEqual(judgeValue(rule, value, baseline));
		expect(result.pass).toBe(pass);
	}
});
