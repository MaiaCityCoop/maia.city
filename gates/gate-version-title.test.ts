// G (I-190) A gate says what its active version tests. Seen 2026-12-09 after I-176: G-48, G-62 and
// G-66 were active on versions asserting the opposite of their titles ("avenMAIA coordinates, she
// does not define"), because activation copied runner, spec and rule from the version but never
// its title or description, and no op could rename a gate. Now gate.define keeps the words on the
// version and the judge's activation copies them; a proposal changes nothing until its PR merges.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { activeGate } from '../test/helpers/active-gate';

let runOp: (name: string, input: unknown, user: any) => Promise<any>;
useLocal('gate-title');
const admin = { id: 'u-gtitle', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const b64 = (s: string) => Buffer.from(s).toString('base64');
const base = {
	runner: 'test',
	scope: 'referenced',
	spec: { path: 'gates/title-probe.test.ts' },
	rule: '== 1',
	strength: 'tested'
};

beforeAll(async () => {
	({ runOp } = await import('../api/ops'));
});

const read = async (id: string) => {
	const g = await runOp('gate.get', { id }, admin);
	return [g.title, g.description];
};

test('a new version renames its gate when it activates, not before', async () => {
	const g = await activeGate(admin, {
		...base,
		title: 'She does not define',
		description: 'Old rule.',
		source: { base64: b64('v1') }
	});
	expect(await read(g.id)).toEqual(['She does not define', 'Old rule.']);

	// Proposed on an intent whose PR has not merged: the gate keeps its words.
	const { id: intent } = await runOp('intent.create', { title: 'Pending rename' }, admin);
	await runOp(
		'gate.define',
		{ ...base, id: g.id, intent, title: 'Not yet', source: { base64: b64('v1b') } },
		admin
	);
	expect(await read(g.id)).toEqual(['She does not define', 'Old rule.']);

	await activeGate(admin, {
		...base,
		id: g.id,
		title: 'She defines, as her person may',
		description: 'New rule.',
		source: { base64: b64('v2') }
	});
	expect(await read(g.id)).toEqual(['She defines, as her person may', 'New rule.']);
});

test('the same test with new words is a rename: one version, its words replaced', async () => {
	const g = await activeGate(admin, {
		...base,
		title: 'Old words',
		source: { base64: b64('same') }
	});
	const again = await activeGate(admin, {
		...base,
		id: g.id,
		title: 'New words',
		description: 'Now said right.',
		source: { base64: b64('same') }
	});
	expect(again.def_hash).toBe(g.def_hash);
	expect(await read(g.id)).toEqual(['New words', 'Now said right.']);
});
