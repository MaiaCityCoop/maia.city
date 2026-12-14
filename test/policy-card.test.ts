// A change to the checks is judged by a person: it must say in words what stops being checked.
import { expect, test } from 'bun:test';
import { changeGroups, checkCode, headline, type Policy } from '../src/lib/policy-card';

const change = (id: string, before: string | null, after: string | null) => ({
	id,
	name: `G-${id}`,
	before,
	after
});
const policy = (over: Partial<Policy> = {}) =>
	({
		mode: 'rotate',
		checks: 335,
		changes: [change('1', null, 'n'), change('2', 'b', 'a'), change('3', 'b', null)],
		about: {
			intent: null,
			checks: 343,
			gates: [
				{ id: '1', title: 'New one', before: null, after: '== 1' },
				{ id: '2', title: 'Weight', before: '<= 9', after: '<= 8' },
				{ id: '3', title: 'Old one', before: '== 1', after: null }
			]
		},
		...over
	}) as Policy;

test('what stops being checked comes first, by title, and a moved limit names both sides', () => {
	expect(changeGroups(policy())).toEqual([
		{
			heading: 'No longer required (1)',
			stops: true,
			items: [{ name: 'G-3', title: 'Old one', rule: '' }]
		},
		{
			heading: 'Changed (1)',
			stops: false,
			items: [{ name: 'G-2', title: 'Weight', rule: 'Limit <= 9 becomes <= 8' }]
		},
		{ heading: 'New (1)', stops: false, items: [{ name: 'G-1', title: 'New one', rule: '' }] }
	]);
});

test('a change without words is still listed, never left out', () => {
	const bare = policy({ about: { intent: null, checks: 343, gates: [] } });
	expect(changeGroups(bare).flatMap((g) => g.items.map((i) => i.name))).toEqual([
		'G-3',
		'G-2',
		'G-1'
	]);
});

test('the headline says how many checks apply before and after', () => {
	const about = policy().about;
	expect(headline(policy())).toBe('343 checks today, 335 after you sign.');
	expect(headline(policy({ checks: 343 }))).toBe('343 checks apply, as many as today.');
	expect(headline(policy({ about: { ...about, checks: null } }))).toBe(
		'335 checks will apply to every release.'
	);
	expect(headline(policy({ mode: 'rollback' }))).toBe('Goes back to the previous 335 checks.');
	expect(checkCode('474e48a8'.padEnd(64, 'b'))).toBe('code 474e 48a8');
});
