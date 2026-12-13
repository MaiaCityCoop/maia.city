import { expect, test } from 'bun:test';
import { checksRuleset, drift, wanted } from '../api/rulesets';

test('strict checks, enforcement at creation and App identity are independently protected', () => {
	const main = checksRuleset('main');
	for (const key of ['strict_required_status_checks_policy', 'do_not_enforce_on_create']) {
		const edited = structuredClone(main);
		const parameters = edited.rules[0].parameters!;
		parameters[key] = !parameters[key];
		expect(drift([main], [edited])[0]).toContain(key);
		delete parameters[key];
		expect(drift([main], [edited])[0]).toContain(key);
	}
	const edited = structuredClone(main);
	const checks = edited.rules[0].parameters!.required_status_checks as {
		integration_id?: number;
	}[];
	delete checks[0].integration_id;
	expect(drift([main], [edited])[0]).toContain('@any');
	expect(drift([main], [main, edited])[0]).toContain('duplicate');
});

test('each pull request parameter is enforced, including nested dismissal actors', () => {
	const original = wanted().find((r) => r.rules.some((x) => x.type === 'pull_request'))!;
	const parameters = original.rules.find((x) => x.type === 'pull_request')!.parameters!;
	for (const key of Object.keys(parameters)) {
		const edited = structuredClone(original);
		delete edited.rules.find((x) => x.type === 'pull_request')!.parameters![key];
		expect(drift([original], [edited])[0]).toContain(key);
	}
	const changed = structuredClone(original);
	changed.rules.find((x) => x.type === 'pull_request')!.parameters!.dismissal_restriction = {
		enabled: false,
		allowed_actors: [{ actor_id: 5, actor_type: 'RepositoryRole' }]
	};
	expect(drift([original], [changed])[0]).toContain('allowed_actors');
});

test('reordering rule keys, merge methods, required checks and rules is harmless', () => {
	const rules = wanted();
	const copy = structuredClone(rules);
	for (const r of copy.reverse())
		for (const rule of r.rules.reverse()) {
			if (!rule.parameters) continue;
			rule.parameters = Object.fromEntries(Object.entries(rule.parameters).reverse());
			for (const key of ['allowed_merge_methods', 'required_status_checks']) {
				const values = rule.parameters[key];
				if (Array.isArray(values)) values.reverse();
			}
		}
	expect(drift(rules, copy)).toEqual([]);
});
