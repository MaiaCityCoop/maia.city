// I-37: an idea is defined only when its goal says how first principles apply to it.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { User } from '../api/identity';

let runOp: (name: string, input: unknown, user: User) => Promise<unknown>;
useLocal('first-principles');
const admin: User = { id: 'u-fp', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };

beforeAll(async () => {
	({ runOp } = await import('../api/ops'));
});

const run = (name: string, input: object = {}) => runOp(name, input, admin) as any;

async function idea(goal: string) {
	const { id } = await run('intent.create', { title: 'Lean', goal, research: 'Why.' });
	await run('todo.add', { intent: id, title: 'Do it' });
	const gate = await run('gate.define', {
		title: 'It works',
		runner: 'test',
		strength: 'tested',
		spec: { path: 'gates/works.test.ts' },
		rule: '== 1',
		source: { base64: Buffer.from(`test ${goal}`).toString('base64') }
	});
	await run('intent.require', { intent: id, gate: gate.id });
	return id as string;
}

const move = (id: string) => run('intent.move', { intent: id, state: 'defined' });
const refusal = 'not_defined: missing a first principles section in the goal';

test('a goal without a first principles section is refused', async () => {
	await expect(move(await idea('## Goal\nShip it.'))).rejects.toThrow(refusal);
});

test('an empty first principles section is refused', async () => {
	await expect(
		move(await idea('## Goal\nShip it.\n\n## First principles\n\n## Next'))
	).rejects.toThrow(refusal);
});

test('a goal with a first principles section is defined', async () => {
	const id = await idea(
		'## Goal\nShip it.\n\n## First principles\nCut the old fallback; one helper instead of two.'
	);
	await move(id);
	expect((await run('intent.get', { intent: id })).state).toBe('defined');
});

test('archiving an idea needs no first principles section', async () => {
	const { id } = await run('intent.create', { title: 'Dropped' });
	await run('intent.move', { intent: id, state: 'archived' });
	expect((await run('intent.get', { intent: id })).state).toBe('archived');
});
