// A change to the checks is judged by a person: it must say in words what stops being checked.
import { expect, test } from 'bun:test';
import {
	changeGroups,
	checkCode,
	effect,
	headline,
	refusal,
	type Policy
} from '../src/lib/policy-card';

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
			tool: 'a',
			gates: [
				{ id: '1', title: 'New one', renamed: null, path: 'n.ts', before: null, after: '== 1' },
				{
					id: '2',
					title: 'Weight',
					renamed: 'Lighter',
					path: 'w.ts',
					before: '<= 9',
					after: '<= 8'
				},
				{ id: '3', title: 'Old one', renamed: null, path: 'o.ts', before: '== 1', after: null }
			]
		},
		...over
	}) as Policy;

test('what stops being checked comes first, by title, and a moved limit names both sides', () => {
	expect(changeGroups(policy())).toEqual([
		{
			heading: 'No longer required (1)',
			stops: true,
			items: [{ name: 'G-3', title: 'Old one', path: 'o.ts', notes: [] }]
		},
		{
			heading: 'Changed (1)',
			stops: false,
			items: [
				{
					name: 'G-2',
					title: 'Weight',
					path: 'w.ts',
					notes: ['Its title becomes: Lighter', 'Limit <= 9 becomes <= 8']
				}
			]
		},
		{
			heading: 'New (1)',
			stops: false,
			items: [{ name: 'G-1', title: 'New one', path: 'n.ts', notes: [] }]
		}
	]);
});

test('a change without words is still listed, never left out', () => {
	const bare = policy({ about: { intent: null, checks: 343, tool: null, gates: [] } });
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

test('a rewritten check and a new delivery tool are said, not hidden in the hashes', () => {
	const same = policy();
	same.about.gates[1] = { ...same.about.gates[1], renamed: null, after: '<= 9' };
	expect(changeGroups(same)[1].items[0].notes).toEqual([
		'Same limit, the check itself is rewritten'
	]);
	expect(effect(policy({ runner: 'a' }))).not.toContain('delivery tool');
	expect(effect(policy({ runner: 'b' }))).toContain('new version of the delivery tool');
});

test('a refusal says nothing was signed; a missing answer never claims that', () => {
	for (const code of ['delivery_busy', 'stale_review', 'bad_signature: x', 'policy_changed', 'odd'])
		expect(refusal(code, 400)).toBeString();
	expect(refusal('stale_review', 400)).toContain('Nothing was signed');
	expect(refusal('internal', 500)).toBeNull();
	expect(refusal('', 0)).toBeNull();
});
