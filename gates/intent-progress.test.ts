import { verifyGate } from '../test/helpers/verified-gate';
import { seedVerdict } from '../test/helpers/historical';
// G (I-87) One progress number per intent: (green gates + done todos) / (all gates + all todos),
// from one function, on the detail circle and as a bar on the board card. Samuel, 2026-12-07: the
// circle counted gates only, and the card showed a description line and an 'N gates' footer
// instead. I-463: an intent's own gates stand in its Done when list, and nowhere else on its page.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { claims, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = {
	id: 'u-progress',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { run, ctx } = useLocal('gate-progress', { as: admin });

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const markup = (file: string) => {
	const src = read(`../src/lib/${file}`);
	return src.slice(src.indexOf('</script>'), src.indexOf('<style>'));
};

test('progress counts gates and todos together', async () => {
	const { progress } = await import('../src/lib/progress');
	expect(progress({ gates: 2, green: 1, todos: 3, done: 2 })).toBeCloseTo(3 / 5);
	expect(progress({ gates: 0, green: 0, todos: 4, done: 1 })).toBeCloseTo(1 / 4);
	expect(progress({ gates: 0, green: 0, todos: 0, done: 0 })).toBe(0);
});

test('the board and the detail page get the same counts for an intent', async () => {
	const { id } = await run('intent.create', { title: 'Progress' });
	// I-73: a gate is active only through its intent's merge; the fixture helper does that.
	const gate = async (title: string) => {
		const g = await activeGate(admin, gateDef(`gates/${title}.test.ts`, { title }));
		await run('intent.require', { intent: id, gate: g.id });
		return g;
	};
	const green = await gate('progress-green');
	await gate('progress-open');
	await seedVerdict(
		ctx,
		{ gate_id: green.id, def_hash: green.def_hash, value: 1 },
		claims.main('e'.repeat(40), { runId: 'p1' })
	);
	const t1 = await run('todo.add', { intent: id, title: 'one' });
	await run('todo.add', { intent: id, title: 'two' });
	await run('todo.update', { id: t1.id, done: true });

	expect((await run('intent.progress'))[id].green).toBe(0);
	await verifyGate(ctx, id, green);
	const all = await run('intent.progress');
	expect(all[id]).toEqual({ gates: 2, green: 1, todos: 2, done: 1 });
	const { countsOf } = await import('../src/lib/progress');
	expect(countsOf(await run('intent.get', { intent: id }))).toEqual(all[id]);
});

test('the detail circle and the board card both draw progress()', () => {
	const detail = read('../src/lib/IntentDetail.svelte');
	expect(detail).toMatch(/progress\(countsOf\(/);
	const board = read('../src/lib/IntentBoard.svelte');
	expect(board).toMatch(/import \{[^}]*progress[^}]*\} from '\.\/progress'/);
	expect(markup('IntentBoard.svelte')).toMatch(/class="bar"[\s\S]*?progress\(/);
});

test('the card has no description line and no gates footer; the PR link stays', () => {
	const card = markup('IntentBoard.svelte');
	expect(card).not.toMatch(/class="desc"/);
	expect(card).not.toMatch(/gatesOf\(/);
	expect(card).toMatch(/PR #\{i\.pr_number\}/);
});

test('the intent page shows its gates once, in Done when, and no list by Skill', () => {
	// I-463: before, skill groups in the side column repeated them.
	expect(markup('IntentDetail.svelte').match(/<DoneWhen /g)).toHaveLength(1);
	expect(markup('IntentDetail.svelte')).not.toMatch(/class="skill"|<GateRow/);
	expect(markup('DoneWhen.svelte')).toMatch(/aria-label="Done when"/);
});
