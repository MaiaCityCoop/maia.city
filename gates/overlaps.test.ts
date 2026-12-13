import { expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { b64, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const ada: User = { id: 'u-ovl-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run } = useLocal('gate-overlaps', { as: ada });

const touches = (...paths: string[]) =>
	`\n\n## Touches\n\n${paths.map((p) => `- \`${p}\``).join('\n')}`;
const goal = (more = '') => `g\n\n## First principles\n\nCuts nothing.${more}`;
const refused = (p: Promise<unknown>) =>
	p.then(
		() => null,
		(e: Error) => e.message
	);

/** An idea with everything intent.move needs, and the given goal. */
async function idea(title: string, g: string) {
	const i = await run('intent.create', { title });
	const gate = await run(
		'gate.define',
		gateDef('gates/x.test.ts', { title: `${title} gate`, source: { base64: b64(title) } })
	);
	await run('intent.require', { intent: i.id, gate: gate.id });
	await run('intent.update', { intent: i.id, research: 'r', goal: g });
	await run('todo.add', { intent: i.id, title: 't' });
	const name = (await run('intent.get', { intent: i.id })).name as string;
	return { id: i.id as string, name };
}
const claimed = async (title: string, g: string) => {
	const i = await idea(title, g);
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	await run('intent.claim', { intent: i.id });
	return i;
};

test('the claim holder cannot define an idea without the files it will touch', async () => {
	const i = await claimed('No file list', goal());
	expect(await refused(run('intent.move', { intent: i.id, state: 'defined' }))).toMatch(
		/not_defined.*touches/i
	);
	await run('intent.update', { intent: i.id, goal: goal(touches('docs/a.md')) });
	await run('intent.move', { intent: i.id, state: 'defined' });
	expect((await run('intent.get', { intent: i.id })).state).toBe('working');
});

test('a shared folder and identical files remain advisory across independent claims', async () => {
	const root = await claimed('Shared folder', goal(touches('api/')));
	await run('intent.move', { intent: root.id, state: 'defined' });
	const file = touches('api/shared.ts');
	const first = await claimed('Shared file', goal(file));
	await run('intent.move', { intent: first.id, state: 'defined' });
	const second = await claimed('Independent work', goal('Builds on ' + root.name + file));
	await run('intent.move', { intent: second.id, state: 'defined' });
	expect((await run('intent.get', { intent: second.id })).state).toBe('working');
	const { overlaps } = await run('intent.overlaps', { intent: second.id });
	expect(overlaps).toContainEqual({
		intent: root.name,
		title: 'Shared folder',
		state: 'working',
		paths: ['api/shared.ts'],
		named: true
	});
	expect(overlaps).toContainEqual({
		intent: first.name,
		title: 'Shared file',
		state: 'working',
		paths: ['api/shared.ts'],
		named: false
	});
});

test('intent.overlaps shows them before anyone moves; unrelated files do not count', async () => {
	const held = await claimed('Holds the judge', goal(touches('api/judge.ts')));
	await run('intent.move', { intent: held.id, state: 'defined' });
	const draft = await idea('Wants the judge', goal(touches('api/judge.ts', 'README.md')));
	const o = await run('intent.overlaps', { intent: draft.id });
	expect(o.touches).toEqual(['api/judge.ts', 'README.md']);
	const hit = o.overlaps.find((x: { intent: string }) => x.intent === held.name);
	expect(hit.paths).toEqual(['api/judge.ts']);
	expect(hit.named).toBe(false);
	const free = await idea('Elsewhere', goal(touches('static/robots.txt')));
	expect((await run('intent.overlaps', { intent: free.id })).overlaps).toEqual([]);
});

test('without a claim, defining stays as before when no files are listed', async () => {
	const i = await idea('Defined by a person', goal());
	await run('intent.move', { intent: i.id, state: 'defined' });
	expect((await run('intent.get', { intent: i.id })).state).toBe('defined');
});
