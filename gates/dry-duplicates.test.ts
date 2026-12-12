// G (I-86) Duplicates are discovered, never merged. Identity is the UUID (G uuid-identity); a
// content hash only finds twins: gate.define names the other gates with an identical version,
// intent.create names open intents with the same title (case, spacing and punctuation set aside),
// and duplicates.list shows every group, so the author can reuse instead of adding a second one.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { User } from '../api/identity';

let run: (name: string, input?: object) => Promise<any>;
useLocal('gate-dupes');
const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, person);
});

const def = (title: string, body = '// twin') => ({
	title,
	runner: 'test',
	spec: { path: 'gates/twin.test.ts' },
	rule: '== 1',
	strength: 'tested',
	source: { base64: Buffer.from(body).toString('base64') }
});

test('gate.define names the gates with an identical version, and keeps its own UUID', async () => {
	const a = await run('gate.define', def('twin one'));
	expect(a.duplicates).toEqual([]);
	const b = await run('gate.define', def('twin two'));
	expect(b.id).not.toBe(a.id);
	expect(b.duplicates.map((d: { id: string }) => d.id)).toEqual([a.id]);
	const c = await run('gate.define', def('not a twin', '// something else'));
	expect(c.duplicates).toEqual([]);
});

test('intent.create names open intents with the same title, whatever the case or spacing', async () => {
	const a = await run('intent.create', { title: 'Sign button: brand yellow' });
	const b = await run('intent.create', { title: '  sign button  brand YELLOW ' });
	expect(b.id).not.toBe(a.id);
	expect(b.duplicates.map((d: { id: string }) => d.id)).toEqual([a.id]);
	await run('intent.move', { intent: a.id, state: 'archived' });
	const c = await run('intent.create', { title: 'Sign button, brand yellow!' });
	expect(c.duplicates.map((d: { id: string }) => d.id)).toEqual([b.id]);
});

test('duplicates.list groups the twins without merging them', async () => {
	const x = await run('intent.create', { title: 'Twin intent' });
	const y = await run('intent.create', { title: 'twin   INTENT' });
	const list = await run('duplicates.list');
	const group = list.intents.find((g: { intents: { id: string }[] }) =>
		g.intents.some((i) => i.id === x.id)
	);
	expect(group.intents.map((i: { id: string }) => i.id)).toEqual([x.id, y.id]);
	expect(Array.isArray(list.gates)).toBe(true);
});
